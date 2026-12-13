import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Bot, Send, X } from 'lucide-react';
import { sendChatMessage } from '../../api/chat.api';
import { errorMessage } from '../../api/axios';
import { useAuthStore } from '../../store/authStore';
import { cn } from '../../utils/cn';

const MAX_MESSAGE_LENGTH = 500; // the server's limit

const WELCOME = {
  id: 'welcome',
  role: 'assistant',
  text:
    'I can look up routes, train times, delays and your bookings. I answer from the live timetable ' +
    'using fixed rules; no AI language model is connected.',
};

const suggestionsFor = (isAdmin) =>
  isAdmin
    ? ['Routes from Cairo to Aswan tomorrow', 'Next trains from Cairo to Luxor', 'Show my bookings', 'System overview']
    : ['Routes from Cairo to Aswan tomorrow', 'Next trains from Cairo to Luxor', 'Show my bookings', 'Help'];

const problemText = (error) => {
  const status = error?.response?.status;
  if (status === 429) return 'Too many messages in a minute. Please wait a moment.';
  if (status === 401) return 'Your session has expired. Sign in again.';
  return errorMessage(error, 'The assistant could not be reached. Check that the server is running.');
};

function Message({ message, onFollow }) {
  const mine = message.role === 'user';
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[88%] rounded-xl px-3 py-2 text-sm leading-relaxed',
          mine ? 'bg-[rgba(0,229,255,0.14)] border border-[rgba(0,229,255,0.3)] text-white' : 'glass-sm text-slate-200'
        )}
      >
        {/* Reply text is rendered as text, never as HTML */}
        <p className="whitespace-pre-line break-words">{message.text}</p>
        {message.links?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {message.links.map((link) => (
              <Link key={link.to} to={link.to} onClick={onFollow} className="btn-cyan px-3 py-1.5 text-xs">
                {link.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Journey assistant: a floating button that opens a conversation panel.
 * It talks to POST /api/chat and shows route answers with a link that opens
 * the Route Planner with the search filled in.
 */
export function ChatWidget() {
  const isAdmin = useAuthStore((s) => s.isAdmin);
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const toggleRef = useRef(null);
  const inputRef = useRef(null);
  const logRef = useRef(null);
  const nextId = useRef(0);

  // Keyboard and screen-reader users: focus follows the panel when it opens or closes
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current === open) return undefined;
    wasOpen.current = open;
    (open ? inputRef : toggleRef).current?.focus();
    return undefined;
  }, [open]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, sending, open]);

  const send = async (raw) => {
    const text = String(raw ?? '').trim();
    if (!text || sending) return;

    setInput('');
    setError(null);
    setMessages((list) => [...list, { id: `m${nextId.current++}`, role: 'user', text }]);
    setSending(true);
    try {
      const data = await sendChatMessage(text);
      setMessages((list) => [
        ...list,
        {
          id: `m${nextId.current++}`,
          role: 'assistant',
          text: data.reply,
          links: data.links ?? [],
          suggestions: data.suggestions ?? [],
        },
      ]);
    } catch (err) {
      setError(problemText(err));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const last = messages[messages.length - 1];
  const suggestions = messages.length === 1 ? suggestionsFor(isAdmin()) : last.suggestions ?? [];

  return (
    <div className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3">
      {open && (
        <motion.div
          role="dialog"
          aria-label="Journey assistant"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: reducedMotion ? 0 : 0.18 }}
          className="glass w-[min(92vw,380px)] h-[min(70vh,540px)] flex flex-col overflow-hidden rounded-2xl"
        >
          <header className="flex items-start justify-between gap-2 px-4 py-3 border-b border-white/10">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#00e5ff]" /> Journey assistant
              </h2>
              <p className="text-[11px] text-slate-500">Rule-based. Answers from the live timetable. No AI model.</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close the assistant"
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/5"
            >
              <X className="w-4 h-4" />
            </button>
          </header>

          <div ref={logRef} role="log" aria-live="polite" aria-label="Conversation" className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
            {messages.map((message) => (
              <Message key={message.id} message={message} onFollow={() => setOpen(false)} />
            ))}
            {sending && <p className="text-xs text-slate-500 px-1">Looking it up…</p>}
            {error && (
              <p role="alert" className="text-xs text-red-400 px-1">
                {error}
              </p>
            )}
          </div>

          {suggestions.length > 0 && !sending && (
            <div className="flex flex-wrap gap-2 px-3 pb-2" aria-label="Suggested questions">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => send(suggestion)}
                  className="badge badge-info py-1.5 px-2.5 text-xs hover:bg-[rgba(0,229,255,0.2)] transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          <form
            className="flex items-center gap-2 px-3 pb-3 pt-1 border-t border-white/10"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              maxLength={MAX_MESSAGE_LENGTH}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Try "routes from Cairo to Aswan tomorrow"'
              aria-label="Message the assistant"
              className="input-glass flex-1 !py-2 text-sm"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              aria-label="Send"
              className="btn-cyan px-3 py-2 text-xs disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
          <p className="px-4 pb-2 text-[11px] text-slate-600">The assistant cannot book, cancel or change a trip.</p>
        </motion.div>
      )}

      <button
        ref={toggleRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? 'Close the assistant' : 'Open the journey assistant'}
        className="btn-cyan px-4 py-2.5 rounded-full text-sm font-bold flex items-center gap-2"
      >
        <Bot className="w-4 h-4" />
        {open ? 'Close' : 'Ask'}
      </button>
    </div>
  );
}
