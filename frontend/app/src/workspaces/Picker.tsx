import { t } from '../shared/i18n';
import { useEffect, useId, useRef, useState } from 'react';
import { Avatar, type AvatarData } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { pageRequest } from '../shared/page';

const searchHelp = t('Wpisz co najmniej 2 znaki, aby wyszukać osobę.');

export interface Candidate {
  id?: string | number;
  name: string;
  email: string;
  avatar: AvatarData;
}
export function PersonIdentity({ person }: { person: Candidate }) {
  return (
    <span className="tasks-responsible-select__person">
      <Avatar data={person.avatar} className="tasks-directory-avatar" />
      <span className="tasks-responsible-select__identity">
        <span className="workplace-team__name" title={person.name}>
          {person.name}
        </span>
        {person.email ? (
          <span className="workplace-team__name" title={person.email}>
            {person.email}
          </span>
        ) : null}
      </span>
    </span>
  );
}
export default function Picker({
  api,
  url,
  token,
  value,
  onChange,
  sharing = false,
  onSelect,
  selection,
  inputId,
  errorId,
}: {
  api: string;
  url: string;
  token: string;
  value: string;
  onChange: (value: string) => void;
  sharing?: boolean;
  onSelect?: (person: Candidate) => void;
  selection?: { people: Candidate[]; onRemove: (person: Candidate) => void };
  inputId?: string;
  errorId?: string;
}) {
  const [people, setPeople] = useState<Candidate[]>([]),
    [selected, setSelected] = useState<Candidate | null>(null),
    [status, setStatus] = useState(searchHelp),
    [index, setIndex] = useState(-1),
    [open, setOpen] = useState(false);
  const id = useId(),
    version = useRef(0),
    request = useRef<AbortController>(),
    timer = useRef<ReturnType<typeof setTimeout>>(),
    host = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    wanted = useRef(value);
  function close() {
    version.current++;
    clearTimeout(timer.current);
    request.current?.abort();
    setOpen(false);
    setIndex(-1);
    setStatus((current) => (current === t('Szukam osób…') ? '' : current));
  }
  function choose(person: Candidate) {
    close();
    const text = selection ? '' : person.email;
    wanted.current = text;
    onChange(text);
    onSelect?.(person);
    setSelected(selection ? null : person);
    setStatus(
      (selection
        ? t('Dodano do wyboru:') + ' '
        : sharing
          ? t('Udostępniasz:') + ' '
          : t('Dodajesz:') + ' ') +
        person.name +
        '.',
    );
    input.current?.focus();
  }
  function search(text: string) {
    close();
    wanted.current = text;
    onChange(text);
    setSelected(null);
    setPeople([]);
    if (text.trim().length < 2) {
      setStatus(searchHelp);
      return;
    }
    setStatus(t('Szukam osób…'));
    const current = version.current;
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      request.current = controller;
      try {
        const result = await pageRequest<{ results: Candidate[]; has_more: boolean }>(
          api,
          url + (url.includes('?') ? '&' : '?') + 'q=' + encodeURIComponent(text.trim()),
          token,
          controller.signal,
        );
        if (current !== version.current || wanted.current !== text) return;
        const exact =
          !selection &&
          result.results.find(
            (p) => p.email.toLocaleLowerCase() === text.trim().toLocaleLowerCase(),
          );
        if (exact) {
          choose(exact);
          return;
        }
        const selectedIds = new Set(selection?.people.map((person) => String(person.id)));
        const matches = selection
          ? result.results.filter((person) => person.id && !selectedIds.has(String(person.id)))
          : result.results;
        setPeople(matches);
        setOpen(matches.length > 0);
        setStatus(
          !matches.length
            ? sharing
              ? t('Brak pasujących osób. Wybierz członka Workspace, który nie ma jeszcze dostępu.')
              : result.results.length
                ? t('Pasujące osoby są już wybrane. Wyszukaj kolejne konto.')
                : t(
                    'Nie znaleziono istniejącego konta, które można dodać. Obecni członkowie nie pojawiają się na liście.',
                  )
            : result.has_more
              ? t('Doprecyzuj wyszukiwanie lub wybierz osobę z listy.')
              : t('Wybierz osobę z listy.'),
        );
      } catch {
        if (!controller.signal.aborted && current === version.current)
          setStatus(
            t('Nie udało się pobrać osób. Zmień tekst wyszukiwania, aby spróbować ponownie.'),
          );
      }
    }, 250);
  }
  useEffect(() => {
    const outside = (e: MouseEvent) => {
      if (!host.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('click', outside);
    return () => {
      version.current++;
      clearTimeout(timer.current);
      request.current?.abort();
      document.removeEventListener('click', outside);
    };
  }, []);
  return (
    <div ref={host} data-team-invite-picker>
      <input
        ref={input}
        id={inputId || id + '-input'}
        name={selection ? undefined : 'email'}
        className="form-input"
        autoComplete="off"
        spellCheck={false}
        placeholder={t('Wpisz imię, nazwisko, ID Ancore lub e-mail')}
        aria-label={inputId ? undefined : t('Osoba lub adres e-mail konta Ancore')}
        aria-invalid={errorId ? true : undefined}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-busy={status === t('Szukam osób…')}
        aria-controls={id + '-results'}
        aria-describedby={errorId ? `${id}-status ${errorId}` : id + '-status'}
        aria-activedescendant={open && index >= 0 ? id + '-' + index : undefined}
        value={value}
        required={!selection}
        onChange={(e) => search(e.target.value)}
        onFocus={() => {
          if (wanted.current.trim() && wanted.current !== selected?.email) search(wanted.current);
        }}
        onBlur={() => {
          clearTimeout(timer.current);
          request.current?.abort();
          version.current++;
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape' && (open || status === t('Szukam osób…'))) {
            e.preventDefault();
            e.stopPropagation();
            close();
            setStatus('');
          } else if (e.key === 'Tab') close();
          else if (open && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Enter') choose(people[Math.max(0, index)]);
            else {
              const next =
                index < 0
                  ? e.key === 'ArrowDown'
                    ? 0
                    : people.length - 1
                  : (index + (e.key === 'ArrowDown' ? 1 : -1) + people.length) % people.length;
              setIndex(next);
              document.getElementById(id + '-' + next)?.scrollIntoView({ block: 'nearest' });
            }
          } else if (selection && e.key === 'Enter') e.preventDefault();
        }}
      />
      <p id={id + '-status'} className="workplace-invite__status" role="status" aria-live="polite">
        {status}
      </p>
      <div
        id={id + '-results'}
        className="workplace-invite__results"
        role="listbox"
        aria-label={
          sharing ? t('Osoby, którym możesz udostępnić') : t('Istniejące konta, które możesz dodać')
        }
        hidden={!open}
      >
        {people.map((person, i) => (
          <button
            key={person.email}
            type="button"
            tabIndex={-1}
            id={id + '-' + i}
            role="option"
            aria-selected={index === i}
            className="tasks-project-menu-button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(person)}
          >
            <PersonIdentity person={person} />
          </button>
        ))}
      </div>
      {selected ? (
        <div className="workplace-invite__selected">
          <PersonIdentity person={selected} />
        </div>
      ) : null}
      {selection?.people.length ? (
        <ul className="workplace-invite__selection" aria-label={t('Wybrane osoby')}>
          {selection.people.map((person) => (
            <li
              key={person.id}
              className="workplace-invite__selected workplace-invite__selected--removable"
            >
              <PersonIdentity person={person} />
              <button
                type="button"
                className="tasks-project-menu-button workplace-invite__remove"
                aria-label={t('Usuń {name}{email} z wyboru', {
                  name: person.name,
                  email: person.email ? ` (${person.email})` : '',
                })}
                onClick={() => {
                  selection.onRemove(person);
                  input.current?.focus();
                  if (!wanted.current.trim())
                    setStatus(t('Usunięto z wyboru:') + ' ' + person.name + '.');
                }}
              >
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
