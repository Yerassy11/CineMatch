import { useEffect, useRef, useState } from 'react'

const roomIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const closeReasons = { 4401: 'login', 4403: 'forbidden', 4404: 'closed', 4409: 'full', 4410: 'inviteOnly' }

export function useWatchRoom(roomId) {
  const socketRef = useRef(null)
  const [state, setState] = useState(null)
  const [messages, setMessages] = useState([])
  const [connection, setConnection] = useState('connecting')
  const [chatError, setChatError] = useState('')
  const [connectionId, setConnectionId] = useState(0)

  useEffect(() => {
    if (!roomIdPattern.test(roomId)) {
      setConnection('closed')
      return
    }
    const token = sessionStorage.getItem('session')
    if (!token) {
      setConnection('login')
      return
    }
    let disposed = false
    let pending
    let wait = 500

    function connect() {
      const url = new URL('/api/v1/rooms/' + roomId + '/live', location.origin)
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      const socket = new WebSocket(url)
      socketRef.current = socket
      let joined = false

      socket.onopen = () => socket.send(JSON.stringify({ token }))
      socket.onmessage = ({ data }) => {
        if (disposed) return
        const packet = JSON.parse(data)
        if (packet.type === 'state') {
          if (!joined) {
            joined = true
            setConnectionId((value) => value + 1)
          }
          wait = 500
          setState({ ...packet, receivedAt: performance.now() })
          setConnection('ready')
        } else if (packet.type === 'chat') {
          setMessages((previous) => {
            const latest = previous.at(-1)?.id ?? 0
            return [...previous, ...packet.messages.filter((item) => item.id > latest)].slice(-100)
          })
        } else if (packet.type === 'error') {
          setChatError(packet.code)
        }
      }
      socket.onclose = ({ code }) => {
        if (disposed) return
        socketRef.current = null
        const reason = closeReasons[code]
        setConnection(reason || 'reconnecting')
        if (!reason) {
          pending = setTimeout(connect, wait)
          wait = Math.min(wait * 2, 5000)
        }
      }
    }

    connect()
    return () => {
      disposed = true
      clearTimeout(pending)
      socketRef.current?.close()
      socketRef.current = null
    }
  }, [roomId])

  function send(packet) {
    const socket = socketRef.current
    if (connection !== 'ready' || socket?.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify(packet))
    return true
  }

  return { state, messages, connection, connectionId, send, chatError, setChatError }
}

export function roomPosition(state, duration, now = performance.now()) {
  const elapsed = state.playing ? (now - state.receivedAt) / 1000 : 0
  return Math.min(duration, state.position + Math.max(0, elapsed))
}
