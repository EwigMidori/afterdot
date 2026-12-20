'use strict'

const messages = new Map([
  [400, '文件为空或发送中断'],
  [401, '接收码有误，请重新输入。'],
  [403, '请使用阅读器显示的完整网址。'],
  [404, '找不到这本书。'],
  [409, '阅读器正忙，请稍后重试。'],
  [410, '连接已结束，请在阅读器重新开启传书。'],
  [413, '超过 32 MB'],
  [422, '文件名或书籍内容无效'],
  [429, '接收码错误次数过多，请在阅读器重新开启传书。'],
  [503, '阅读器未响应，请检查书架。'],
  [507, '阅读器保存失败，请检查剩余空间。'],
])

class TransferError extends Error {
  constructor(status, cause) {
    super(messages.get(status) ?? '连接异常，请检查阅读器。', {cause})
    this.status = status
  }
}

async function request(abort, code, path, headers, body) {
  const timeout = setTimeout(() => abort.abort(), 95_000)
  try {
    const response = await fetch(path, {
      method: 'POST', mode: 'same-origin', redirect: 'error', credentials: 'omit',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Afterdot-Code': code, ...headers },
      body, cache: 'no-store', signal: abort.signal,
    })
    if (!response.ok) throw new TransferError(response.status)
    if (path === '/shelf') return await response.json()
    if (response.status !== (path === '/upload' ? 201 : 204)) throw new TransferError(503)
  } catch (error) {
    if (error instanceof TransferError) throw error
    throw new TransferError(503, error)
  } finally {
    clearTimeout(timeout)
  }
}

function validBook(book) {
  return book && typeof book.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(book.id)
    && typeof book.title === 'string' && typeof book.author === 'string'
    && ['txt', 'epub', 'mobi', 'azw3'].includes(book.format)
    && Number.isFinite(book.progress) && book.progress >= 0 && book.progress <= 1
}

function invalidFile(file) {
  if (!file.size) return messages.get(400)
  if (file.size > 32 * 1024 * 1024) return messages.get(413)
  if (!/\.(epub|txt|mobi|azw3)$/i.test(file.name)) return '格式不支持'
  if (/^[.]|[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/u.test(file.name.trim())
    || new TextEncoder().encode(file.name).byteLength > 240) return messages.get(422)
}

function mount(doc) {
  const get = id => doc.getElementById(id)
  const code = get('code')
  const picker = get('book')
  const send = get('send')
  const edit = get('edit')
  const title = get('title')
  let pairing = ''
  let deadline = 0
  let busy = false
  let abort
  let checking = false
  let books = []
  let queue = []
  let limit = 30

  const post = async (path, headers, body) => {
    const pending = new AbortController()
    abort = pending
    const response = await request(pending, pairing, path, headers, body)
    if (pending.signal.aborted || !pairing) throw new TransferError(410)
    return response
  }
  const show = (text, error = false) => {
    get('status').textContent = text
    get('status').toggleAttribute('data-error', error)
  }
  const lock = active => {
    busy = active
    get('workspace').setAttribute('aria-busy', String(active))
    for (const control of doc.querySelectorAll('button,#book,#code')) control.disabled = active
  }
  const selectFiles = files => {
    if (busy || !pairing || !files.length) return
    show('')
    get('queue').replaceChildren()
    queue = Array.from(files, file => {
      const row = doc.createElement('li')
      const name = doc.createElement('span')
      const status = doc.createElement('small')
      name.textContent = file.name
      const issue = invalidFile(file)
      status.textContent = issue || '待发送'
      status.toggleAttribute('data-error', Boolean(issue))
      row.append(name, status)
      get('queue').append(row)
      return issue ? null : {file, status}
    }).filter(Boolean)
    picker.value = ''
    send.hidden = !queue.length
    send.textContent = '发送 ' + queue.length + ' 本书'
  }
  const disconnect = message => {
    abort?.abort()
    pairing = ''
    deadline = 0
    books = []
    queue = []
    picker.value = code.value = title.value = get('search').value = ''
    get('queue').replaceChildren()
    get('shelf').replaceChildren()
    get('target').textContent = get('shelf-label').textContent = ''
    send.hidden = get('workspace').hidden = get('session').hidden = true
    get('pair').after(get('status'))
    get('pair').hidden = false
    edit.close()
    get('editor').onsubmit = null
    show(message, Boolean(message))
  }
  const ensureActive = () => {
    if (!pairing || Date.now() >= deadline) throw new TransferError(410)
  }
  const act = async task => {
    if (busy) return
    lock(true)
    show('')
    try {
      await task()
    } catch (error) {
      if ([401,403,410,429].includes(error.status)) disconnect(error.message)
      else show(error.message || '操作失败，请重试。', true)
    } finally {
      abort = undefined
      lock(false)
    }
  }
  const tick = () => {
    if (!deadline) return
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
    get('remaining').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
    if (!seconds) disconnect(messages.get(410))
  }
  // Drop the catalog when the phone closes the sheet before its deadline.
  const checkConnection = async () => {
    if (!deadline || busy || checking) return
    const controller = new AbortController()
    const current = pairing
    const timeout = setTimeout(() => controller.abort(), 4500)
    checking = true
    try {
      await request(controller, current, '/check')
    } catch (error) {
      if (current === pairing && !busy && error.status !== 409) disconnect(messages.get(410))
    } finally {
      clearTimeout(timeout)
      checking = false
    }
  }
  const showBooks = () => {
    const query = get('search').value.trim().toLowerCase()
    const results = books.filter(item => (item.title + ' ' + item.author).toLowerCase().includes(query))
    get('shelf').replaceChildren()
    for (const item of results.slice(0, limit)) {
      const row = get('row').content.firstElementChild.cloneNode(true)
      row.querySelector('strong').textContent = item.title
      row.querySelector('small').textContent = [
        item.author, item.format.toUpperCase(), Math.round(item.progress * 100) + '%',
      ].filter(Boolean).join(' · ')
      for (const action of row.querySelectorAll('button')) {
        action.disabled = busy
        action.addEventListener('click', () => manage(item, action.classList.contains('remove')))
      }
      get('shelf').append(row)
    }
    get('more').hidden = results.length <= limit
    get('empty').textContent = results.length ? '' : query ? '没有匹配的书籍' : '书架暂无书籍'
  }
  const refresh = async () => {
    const shelf = await post('/shelf')
    if (!['ja', 'en'].includes(shelf?.profile) || !Array.isArray(shelf.books)
      || !shelf.books.every(validBook) || !Number.isInteger(shelf.seconds) || shelf.seconds < 1
      || shelf.seconds > 900) throw new TransferError(503)
    books = shelf.books
    get('shelf-label').textContent = (shelf.profile === 'en' ? '英语' : '日语') + '书架 · ' + books.length
    get('transfer').append(get('status'))
    get('pair').hidden = true
    get('workspace').hidden = get('session').hidden = false
    deadline = Date.now() + shelf.seconds * 1000
    tick()
    showBooks()
  }
  const manage = (item, remove) => {
    if (busy) return
    get('action').textContent = remove ? '移除这本书？' : '更改书名'
    get('target').textContent = remove ? '《' + item.title + '》将从阅读器移除。' : ''
    title.hidden = title.disabled = remove
    title.value = remove ? '' : item.title
    get('issue').textContent = ''
    get('confirm').textContent = remove ? '移除' : '保存'
    get('confirm').classList.toggle('danger', remove)
    get('editor').onsubmit = event => {
      event.preventDefault()
      const value = title.value.trim()
      if (!remove && (!value || Array.from(value).length > 120
        || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value))) {
        get('issue').textContent = '书名需为 1 至 120 个有效字符。'
        return
      }
      edit.close()
      act(async () => {
        ensureActive()
        const headers = { 'X-Afterdot-Id': item.id }
        if (!remove) headers['X-Afterdot-Title'] = encodeURIComponent(value)
        try {
          await post(remove ? '/remove' : '/rename', headers)
        } catch (error) {
          if (error.status === 404) await refresh()
          throw error
        }
        await refresh()
      })
    }
    edit.showModal()
    if (remove) get('cancel').focus()
    else title.select()
  }
  get('pair').addEventListener('submit', event => {
    event.preventDefault()
    if (!/^[0-9]{6}$/.test(code.value)) return show(messages.get(401), true)
    act(async () => {
      pairing = code.value
      code.value = ''
      show('正在连接…')
      try {
        await refresh()
        show('')
        get('shelf-label').focus({preventScroll:true})
      } catch (error) {
        pairing = ''
        throw error
      }
    })
  })
  get('disconnect').onclick = () => disconnect('')
  get('refresh').onclick = () => act(refresh)
  get('cancel').onclick = () => edit.close()
  get('search').oninput = () => { limit = 30; showBooks() }
  get('more').onclick = () => { limit += 30; showBooks() }
  picker.onchange = () => selectFiles(picker.files)
  const drop = get('drop')
  doc.addEventListener('dragover', event => {
    event.preventDefault()
    drop.classList.toggle('dragging', !busy && Boolean(pairing))
  })
  doc.addEventListener('dragleave', event => {
    if (!event.relatedTarget) drop.classList.remove('dragging')
  })
  doc.addEventListener('drop', event => {
    event.preventDefault()
    drop.classList.remove('dragging')
    if (!edit.open) selectFiles(event.dataTransfer.files)
  })
  send.onclick = () => act(async () => {
    const pending = queue
    send.hidden = true
    let completed = 0
    for (const {file, status} of pending) {
      ensureActive()
      status.textContent = '发送中…'
      try {
        await post('/upload', { 'X-Afterdot-Name': encodeURIComponent(file.name) }, file)
        status.textContent = '已导入'
        completed++
      } catch (error) {
        status.textContent = error.message
        status.toggleAttribute('data-error', true)
        if ([401,403,410,429].includes(error.status)) throw error
      }
    }
    queue = []
    show('已导入 ' + completed + ' / ' + get('queue').childElementCount + ' 本')
    ensureActive()
    await refresh()
  })
  doc.defaultView.setInterval(tick, 1000)
  doc.defaultView.setInterval(checkConnection, 8000)
  doc.defaultView.addEventListener('pagehide', () => disconnect(''))
}

mount(document)
