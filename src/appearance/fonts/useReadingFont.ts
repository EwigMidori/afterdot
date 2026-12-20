import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import type { Language } from '../../language/courses'
import { type ReadingFace, readingFont, type StoredFace } from './catalog'
import { loadStoredFont } from './fontStorage'

export const fontKey = (profile: Language, face?: StoredFace) => ['reading-font', profile, face] as const

export function useFontResource(profile: Language, face?: StoredFace) {
  const { data, isLoading, isError } = useQuery({
    queryKey: fontKey(profile, face),
    queryFn: () => (face ? loadStoredFont(window.caches, profile, face) : null),
    enabled: !!face,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })
  const [resource, setResource] = useState<{ file: Blob; url: string }>()
  useEffect(() => {
    if (!data) {
      setResource(undefined)
      return
    }
    const url = URL.createObjectURL(data)
    setResource({ file: data, url })
    return () => URL.revokeObjectURL(url)
  }, [data])
  return { url: resource && resource.file === data ? resource.url : undefined, isLoading, isError }
}

export function useReadingFont(face: ReadingFace, profile: Language) {
  const { url } = useFontResource(profile, face === 'custom' || face === 'noto' ? face : undefined)
  return useMemo(() => readingFont(face, profile, document.baseURI, url), [face, profile, url])
}
