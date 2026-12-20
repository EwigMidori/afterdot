import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useState } from 'react'
import type { ShelfAccess } from '../../library/shelfEdit'
import { processRequest } from '../processRequest'
import { type Ready, receiver } from '../receiver'

export function useReceiver(doc: Document, close: () => void, shelf: ShelfAccess) {
  const leave = useEffectEvent(close)
  const [notice, notify] = useState('')
  const local = { networkMode: 'always', retry: false, gcTime: 0 } as const
  const { mutate: stop } = useMutation({ mutationFn: receiver.stop, ...local })
  const {
    mutate: start,
    data: session,
    error: startError,
  } = useMutation({
    mutationFn: async (scope: AbortController) => {
      const ticket = await receiver.start()
      const release = () => stop(ticket.sessionId)
      if (scope.signal.aborted) release()
      else scope.signal.addEventListener('abort', release, { once: true })
      return { ticket, scope }
    },
    scope: { id: 'wifi-start' },
    ...local,
  })
  useEffect(() => {
    const scope = new AbortController()
    const exit = () => {
      scope.abort()
      leave()
    }
    const background = () => {
      if (doc.visibilityState === 'hidden') exit()
    }
    if (doc.visibilityState === 'hidden') {
      exit()
      return
    }
    start(scope)
    doc.addEventListener('visibilitychange', background)
    doc.defaultView?.addEventListener('pagehide', exit)
    return () => {
      scope.abort()
      doc.removeEventListener('visibilitychange', background)
      doc.defaultView?.removeEventListener('pagehide', exit)
    }
  }, [doc, start])
  const { mutate: apply, error: writeError } = useMutation({
    mutationFn: processRequest,
    onSuccess: (message) => {
      if (message) notify(message)
    },
    ...local,
  })
  const sessionId = session?.ticket.sessionId
  // A poll claims each request once. Heartbeats keep the lease alive while a
  // large book is still being validated and streamed into local storage.
  const { data: status, error: pollError } = useQuery({
    queryKey: ['wifi', sessionId, 'status'],
    enabled: Boolean(sessionId) && !writeError,
    queryFn: () => {
      if (!sessionId) throw new Error('Missing transfer session')
      return receiver.poll(sessionId)
    },
    refetchInterval: (query) => (query.state.error ? false : 350),
    refetchOnWindowFocus: false,
    ...local,
  })
  const error = startError ?? pollError ?? writeError
  const accept = useEffectEvent((job: Ready) => {
    if (!session || session.scope.signal.aborted) return
    apply({ job, shelf, ticket: session.ticket, signal: session.scope.signal })
  })
  useEffect(() => {
    if (error) session?.scope.abort()
    else if (status?.stage === 'ready') accept(status)
  }, [session, error, status])
  return { ticket: session?.ticket, status, error, notice }
}
