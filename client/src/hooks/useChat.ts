import { useRef, useCallback, useEffect, useState } from 'react';
import type { WSMessage, ChatState, MatchPreferences } from '../types';

interface UseChatOptions {
  userId?: string;
  onStateChange?: (state: ChatState) => void;
  onSignal?: (data: unknown) => void;
  onPartnerLeft?: () => void;
  onMatched?: (role: 'initiator' | 'receiver') => void;
  onChatMessage?: (data: { text: string }) => void;
}

export function useChat(options: UseChatOptions = {}) {
  const ws = useRef<WebSocket | null>(null);
  const [state, setState] = useState<ChatState>('idle');
  const [connected, setConnected] = useState(false);
  const [partnerSessionId, setPartnerSessionId] = useState<string | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const keepaliveTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const connectPromise = useRef<Promise<void> | null>(null);

  const stateRef = useRef<ChatState>('idle');
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const updateState = useCallback((next: ChatState) => {
    stateRef.current = next;
    setState(next);
    optionsRef.current.onStateChange?.(next);
  }, []);

  const send = useCallback((msg: WSMessage) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify(msg));
    }
  }, []);

  const connect = useCallback(() => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (connectPromise.current) {
      return connectPromise.current;
    }

    const promise = new Promise<void>((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const socket = new WebSocket(`${proto}://${location.host}`);

      socket.onopen = () => {
        setConnected(true);
        ws.current = socket;
        connectPromise.current = null;
        if (keepaliveTimer.current) clearInterval(keepaliveTimer.current);
        keepaliveTimer.current = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
        if (optionsRef.current.userId) {
          socket.send(JSON.stringify({ type: 'authenticate', userId: optionsRef.current.userId }));
        }
        resolve();
      };

      socket.onerror = () => {
        connectPromise.current = null;
        reject(new Error('WebSocket connection failed'));
      };

      socket.onclose = () => {
        connectPromise.current = null;
        if (keepaliveTimer.current) {
          clearInterval(keepaliveTimer.current);
          keepaliveTimer.current = undefined;
        }
        setConnected(false);
        setPartnerSessionId(null);
        ws.current = null;
        if (stateRef.current !== 'idle') {
          updateState('idle');
        }
      };

      socket.onmessage = (event) => {
        let msg: WSMessage;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        switch (msg.type) {
          case 'waiting':
            setPartnerSessionId(null);
            updateState('searching');
            break;
          case 'matched':
            setPartnerSessionId(msg.partnerSessionId ?? null);
            updateState('connecting');
            optionsRef.current.onMatched?.(msg.role!);
            break;
          case 'signal':
            optionsRef.current.onSignal?.(msg.data);
            break;
          case 'partner-left':
            setPartnerSessionId(null);
            optionsRef.current.onPartnerLeft?.();
            break;
          case 'chat':
            if (msg.data && typeof msg.data === 'object' && 'text' in msg.data) {
              optionsRef.current.onChatMessage?.(msg.data as { text: string });
            }
            break;
        }
      };
    });

    connectPromise.current = promise;
    return promise;
  }, [updateState]);

  const startMatching = useCallback(async (preferences?: MatchPreferences) => {
    try {
      await connect();
      send({ type: 'ready', preferences });
      updateState('searching');
    } catch {
      updateState('idle');
      throw new Error('Failed to connect');
    }
  }, [connect, send, updateState]);

  const next = useCallback(() => {
    send({ type: 'next' });
    updateState('searching');
  }, [send, updateState]);

  const stop = useCallback(() => {
    send({ type: 'stop' });
    updateState('idle');
  }, [send, updateState]);

  const report = useCallback((reason: string) => {
    send({ type: 'report', reason });
  }, [send]);

  const sendChatMessage = useCallback((text: string) => {
    send({ type: 'chat', data: { text } });
  }, [send]);

  const setConnectedState = useCallback(() => {
    updateState('connected');
  }, [updateState]);

  useEffect(() => {
    const timer = reconnectTimer.current;
    return () => {
      if (timer) clearTimeout(timer);
      if (keepaliveTimer.current) clearInterval(keepaliveTimer.current);
      if (ws.current) {
        ws.current.onclose = null;
        ws.current.close();
        ws.current = null;
      }
    };
  }, []);

  return {
    state,
    connected,
    partnerSessionId,
    send,
    sendSignal: (data: unknown) => send({ type: 'signal', data }),
    sendChatMessage,
    startMatching,
    next,
    stop,
    report,
    setConnectedState,
  };
}
