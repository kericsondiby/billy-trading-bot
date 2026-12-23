import { useEffect, useRef } from 'react'
import { api, ApiError, wsUrl } from '@/api/client'
import { useAuth } from '@/hooks/auth-context'
import { useStatusStore } from '@/store/statusStore'
import type { WsMessage } from '@/api/types'

const MAX_BACKOFF_MS = 30_000
const BASE_BACKOFF_MS = 1_000
// If the socket hasn't reached OPEN within this window, or drops this many
// times in a row, fall back to polling while reconnection keeps retrying
// quietly in the background.
const CONNECT_TIMEOUT_MS = 4_000
const FAILURES_BEFORE_POLL_FALLBACK = 2
const POLL_INTERVAL_MS = 3_000
// Application close code sent by the backend when the WS handshake carries no
// authenticated session (main.py: `websocket.close(code=4401)`).
const WS_UNAUTHORIZED_CODE = 4401

/**
 * Connects to the live status WebSocket, reconnecting with exponential
 * backoff. If the socket cannot be established, transparently falls back
 * to polling GET /api/status every 3s so the dashboard stays usable even
 * when the WS endpoint is unreachable (e.g. during frontend-only dev
 * without a live backend). Call once near the app root.
 */
export function useWebSocket(): void {
  const applySnapshot = useStatusStore((s) => s.applySnapshot)
  const appendLog = useStatusStore((s) => s.appendLog)
  const setConnection = useStatusStore((s) => s.setConnection)
  const { expire } = useAuth()
  const expireRef = useRef(expire)
  expireRef.current = expire

  // Keep the latest store actions in refs so the connection effect below
  // never needs to re-run when they change identity.
  const applySnapshotRef = useRef(applySnapshot)
  const appendLogRef = useRef(appendLog)
  const setConnectionRef = useRef(setConnection)
  applySnapshotRef.current = applySnapshot
  appendLogRef.current = appendLog
  setConnectionRef.current = setConnection

  useEffect(() => {
    let cancelled = false
    let socket: WebSocket | null = null
    let reconnectAttempt = 0
    let consecutiveFailures = 0
    let connectTimer: ReturnType<typeof setTimeout> | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let pollTimer: ReturnType<typeof setInterval> | null = null
    let pollingActive = false

    const clearConnectTimer = () => {
      if (connectTimer) {
        clearTimeout(connectTimer)
        connectTimer = null
      }
    }

    const stopPolling = () => {
      if (pollTimer) {
        clearInterval(pollTimer)
        pollTimer = null
      }
      pollingActive = false
    }

    const startPolling = () => {
      if (pollingActive || cancelled) return
      pollingActive = true
      setConnectionRef.current('polling')
      const poll = () => {
        api
          .status()
          .then((snapshot) => {
            if (!cancelled) applySnapshotRef.current(snapshot)
          })
          .catch((err: unknown) => {
            // A 401 isn't transient: the session is gone (expired cookie, or
            // the backend restarted with a different SECRET_KEY). Retrying
            // forever would leave the dashboard showing frozen numbers as if
            // it were still live. Send the user back to the login screen.
            if (err instanceof ApiError && err.status === 401) {
              stopPolling()
              cancelled = true
              expireRef.current()
              return
            }
            // Anything else is transient; keep polling.
          })
      }
      poll()
      pollTimer = setInterval(poll, POLL_INTERVAL_MS)
    }

    const scheduleReconnect = () => {
      if (cancelled) return
      const delay = Math.min(BASE_BACKOFF_MS * 2 ** reconnectAttempt, MAX_BACKOFF_MS)
      reconnectAttempt += 1
      reconnectTimer = setTimeout(connect, delay)
    }

    const connect = () => {
      if (cancelled) return
      setConnectionRef.current(pollingActive ? 'polling' : 'connecting')

      try {
        socket = new WebSocket(wsUrl())
      } catch {
        consecutiveFailures += 1
        if (consecutiveFailures >= FAILURES_BEFORE_POLL_FALLBACK) startPolling()
        scheduleReconnect()
        return
      }

      connectTimer = setTimeout(() => {
        if (socket && socket.readyState !== WebSocket.OPEN) {
          socket.close()
        }
      }, CONNECT_TIMEOUT_MS)

      socket.onopen = () => {
        clearConnectTimer()
        reconnectAttempt = 0
        consecutiveFailures = 0
        stopPolling()
        setConnectionRef.current('open')
      }

      socket.onmessage = (event: MessageEvent<string>) => {
        try {
          const message = JSON.parse(event.data) as WsMessage
          if (message.type === 'status') {
            applySnapshotRef.current(message.payload)
          } else if (message.type === 'log') {
            appendLogRef.current(message.payload)
          }
        } catch {
          // Ignore malformed frames rather than crashing the connection.
        }
      }

      socket.onerror = () => {
        // onclose fires right after; let it own reconnect/backoff logic.
      }

      socket.onclose = (event: CloseEvent) => {
        clearConnectTimer()
        socket = null
        if (cancelled) return

        // 4401 is the backend's "no valid session" close code (see main.py).
        // Reconnecting can't fix that, and polling would only 401 too.
        if (event.code === WS_UNAUTHORIZED_CODE) {
          cancelled = true
          stopPolling()
          expireRef.current()
          return
        }

        consecutiveFailures += 1
        if (consecutiveFailures >= FAILURES_BEFORE_POLL_FALLBACK) startPolling()
        else setConnectionRef.current('connecting')
        scheduleReconnect()
      }
    }

    connect()

    return () => {
      cancelled = true
      clearConnectTimer()
      if (reconnectTimer) clearTimeout(reconnectTimer)
      stopPolling()
      if (socket) {
        socket.onopen = null
        socket.onmessage = null
        socket.onerror = null
        socket.onclose = null
        socket.close()
      }
    }
  }, [])
}
