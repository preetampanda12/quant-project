import { FormEvent, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Bot, Send, ShieldCheck, User } from 'lucide-react';
import { PageHeader } from '../components/page-header';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { MarkdownContent } from '../components/markdown-content';
import { api, formatIst } from '../services/api';

interface Message {
  id: string;
  role: string;
  content: string;
  sourceSessions: string[] | null;
  createdAt: string;
}

interface Conversation {
  id: string;
  title: string;
  messages: Message[];
}

const suggestions = [
  'Aaj aur pichhle din ki news ke saath BULLISH, BEARISH ya SIDEWAYS bias do.',
  'Aaj ki ETH news ka evidence-based report do.',
  "Compare today's Open Interest with the previous 20 sessions.",
  'Which five sessions had the highest volatility?',
];

export function AssistantPage() {
  const [conversationId, setConversationId] = useState<string>();
  const [input, setInput] = useState('');
  const [local, setLocal] = useState<Message[]>([]);
  const bottom = useRef<HTMLDivElement>(null);

  const conversations = useQuery({
    queryKey: ['conversations'],
    queryFn: () => api<Conversation[]>('/ai/conversations?limit=20'),
  });

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' });
  }, [local]);

  const mutation = useMutation({
    mutationFn: (message: string) =>
      api<{ conversationId: string; message: Message; sources: string[] }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ conversationId, message }),
      }),
    onSuccess: (result) => {
      setConversationId(result.conversationId);
      setLocal((current) => [...current, result.message]);
      void conversations.refetch();
    },
    onError: (error) =>
      setLocal((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: `The research service could not answer: ${error instanceof Error ? error.message : 'Unknown error'}`,
          sourceSessions: null,
          createdAt: new Date().toISOString(),
        },
      ]),
  });

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const message = input.trim();
    if (!message || mutation.isPending) return;
    setLocal((current) => [
      ...current,
      { id: crypto.randomUUID(), role: 'user', content: message, sourceSessions: null, createdAt: new Date().toISOString() },
    ]);
    setInput('');
    mutation.mutate(message);
  };

  return (
    <>
      <PageHeader
        eyebrow="Database-grounded AI"
        title="AI research assistant"
        description="The assistant can access verified records only through named, read-only tools. It cannot run SQL, change collection state, expose secrets, or execute trades."
      />
      <div className="grid min-h-[680px] gap-5 xl:grid-cols-[270px_1fr]">
        <Card className="hidden h-fit xl:block">
          <div className="border-b border-line p-4">
            <Button
              className="w-full"
              variant="outline"
              onClick={() => {
                setConversationId(undefined);
                setLocal([]);
              }}
            >
              New research thread
            </Button>
          </div>
          <div className="max-h-[520px] overflow-y-auto">
            {conversations.data?.map((conversation) => (
              <button
                key={conversation.id}
                className="w-full border-b border-line p-4 text-left text-xs text-muted hover:bg-panel hover:text-slate-200"
                onClick={() => {
                  setConversationId(conversation.id);
                  setLocal(conversation.messages);
                }}
              >
                <div className="truncate text-slate-200">{conversation.title}</div>
                <div className="mt-1">{conversation.messages.length} messages</div>
              </button>
            ))}
          </div>
        </Card>
        <Card className="flex min-h-[680px] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="rounded-md border border-accent/20 bg-accent/10 p-2">
                <Bot className="h-4 w-4 text-accent" />
              </div>
              <div>
                <div className="text-sm font-semibold">ETH research copilot</div>
                <div className="text-[10px] text-muted">
                  {conversationId ? 'Grounded conversation' : 'New conversation'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-positive">
              <ShieldCheck className="h-3.5 w-3.5" />
              Read-only tools
            </div>
          </div>
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {!local.length && (
              <div className="mx-auto mt-12 max-w-xl text-center">
                <Bot className="mx-auto h-8 w-8 text-slate-600" />
                <h2 className="mt-4 text-base font-semibold">Ask about verified session data</h2>
                <p className="mt-2 text-xs leading-5 text-muted">
                  Answers requiring facts invoke database tools before the model responds.
                </p>
                <div className="mt-6 grid gap-2 sm:grid-cols-2">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      className="rounded-md border border-line bg-panel p-3 text-left text-xs text-muted transition-colors hover:border-slate-500 hover:text-slate-200"
                      onClick={() => {
                        setInput(suggestion);
                      }}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {local.map((message) => (
              <div key={message.id} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : ''}`}>
                {message.role !== 'user' && (
                  <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded bg-accent/10">
                    <Bot className="h-3.5 w-3.5 text-accent" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-lg border px-4 py-3 text-sm leading-6 ${
                    message.role === 'user' ? 'border-accent/20 bg-accent/10' : 'border-line bg-panel'
                  }`}
                >
                  <MarkdownContent content={message.content} />
                  {message.sourceSessions?.length ? (
                    <div className="mt-3 border-t border-line pt-2 text-[10px] text-muted">
                      Sources: {message.sourceSessions.join(', ')} · {formatIst(message.createdAt, true)}
                    </div>
                  ) : null}
                </div>
                {message.role === 'user' && (
                  <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded bg-slate-800">
                    <User className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
            ))}
            {mutation.isPending && (
              <div className="flex items-center gap-3 text-xs text-muted">
                <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
                Querying authorized research tools…
              </div>
            )}
            <div ref={bottom} />
          </div>
          <form className="border-t border-line p-4" onSubmit={submit}>
            <div className="flex gap-2">
              <textarea
                className="focus-ring min-h-11 flex-1 resize-none rounded-md border border-line bg-panel px-3 py-3 text-sm placeholder:text-slate-600"
                rows={1}
                maxLength={4000}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about news, OI, CVD, funding, liquidations, or data quality…"
              />
              <Button size="icon" className="h-11 w-11" disabled={!input.trim() || mutation.isPending} aria-label="Send">
                <Send className="h-4 w-4" />
              </Button>
            </div>
            <p className="mt-2 text-[10px] text-muted">
              Scenario-based research bias only. No execution instructions, guaranteed returns, or arbitrary database access.
            </p>
          </form>
        </Card>
      </div>
    </>
  );
}
