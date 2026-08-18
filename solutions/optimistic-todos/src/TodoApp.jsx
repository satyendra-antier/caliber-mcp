/** UI: React Query useMutation with the same option objects as tests. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createTodoMutations, TODOS_KEY } from './mutations';

export function TodoApp({ api, ui }) {
  const queryClient = useQueryClient();
  const m = createTodoMutations(queryClient, api, ui);

  const list = useQuery({
    queryKey: TODOS_KEY,
    queryFn: () => api.list(),
  });

  const add = useMutation(m.add);
  const toggle = useMutation(m.toggle);
  const remove = useMutation(m.remove);

  const banner = ui.getBanner();
  const todos = list.data || [];

  return (
    <div>
      {banner ? (
        <div role="alert">
          <span>{banner.message}</span>
          <button type="button" onClick={() => { ui.clearBanner(); banner.retry?.(); }}>
            Retry
          </button>
          <button type="button" onClick={() => ui.clearBanner()}>
            Dismiss
          </button>
        </div>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const title = String(new FormData(e.currentTarget).get('title') || '').trim();
          if (!title) return;
          add.mutate(title);
          e.currentTarget.reset();
        }}
      >
        <input name="title" aria-label="New todo" />
        <button type="submit" disabled={add.isPending}>
          Add{add.isPending ? '…' : ''}
        </button>
      </form>

      <ul>
        {todos.map((t) => {
          const busy = ui.pending.has(t.id);
          const deleteInFlight = busy && remove.isPending && remove.variables === t.id;
          return (
            <li key={t.id}>
              <button
                type="button"
                disabled={deleteInFlight}
                onClick={() => toggle.mutate(t.id)}
              >
                {t.done ? '☑' : '☐'} {t.title}
              </button>
              {busy ? <span aria-label="saving">…</span> : null}
              <button type="button" onClick={() => remove.mutate(t.id)} disabled={false}>
                Delete
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
