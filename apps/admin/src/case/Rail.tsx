import { Icon } from '@legalpuente/ui/Icon';
import { useId, useState, type ReactNode } from 'react';
import type { OpenedCase } from '../model';
import type { SimilarCase } from '../similarity';
import { useAdmin, useStrings } from '../store';
import { RecentActivity, type AuditState } from './Audit';
import { IdentityBlock, type IdentityReveal } from './Consent';
import { DecisionBlock, StatusBlock } from './Decision';
import { groupSuggestions, withGroup } from './format';
import type { CaseTab } from './Header';
import { RelatedSummary } from './Related';
import { CHANNEL_LABEL, S } from './strings';
import { useTranscripts } from './Transcript';

interface Props {
  item: OpenedCase;
  related: readonly SimilarCase[];
  identity: IdentityReveal;
  audit: { state: AuditState; reload(): void };
  appendNote(label: string, text: string): Promise<void>;
  onSelect(code: string): void;
  onTab(tab: CaseTab): void;
  onShowIdentity(): void;
}

/**
 * The ticket stub torn off the case sheet: status, decision, additions, contact, groups, identity, related cases and
 * recent activity, always in view beside the case. On a narrow sheet it folds into a strip under the header that
 * keeps status and decision visible and opens for the rest.
 */
export function CaseRail({ item, related, identity, audit, appendNote, onSelect, onTab, onShowIdentity }: Props) {
  const { locale } = useAdmin();
  const s = useStrings(S);
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const { appendsTo, additions } = item.record;
  const channels = item.testimony.contactChannels;

  return (
    <aside className="case-rail" aria-label={s.rail} data-open={open || undefined}>
      <RailSection title={s.status} className="rail-key">
        <StatusBlock key={item.record.status} item={item} />
      </RailSection>
      <RailSection title={s.decision} className="rail-key">
        <DecisionBlock item={item} appendNote={appendNote} />
      </RailSection>
      <button type="button" className="rail-toggle" aria-expanded={open} aria-controls={moreId} onClick={() => setOpen((o) => !o)}>
        {open ? s.railLess : s.railMore}
        <Icon name="chevron" small />
      </button>
      <div className="rail-more" id={moreId}>
        {appendsTo || additions.length ? (
          <RailSection title={s.additions} className="rail-additions">
            {appendsTo ? (
              <p className="rail-addition">
                {s.appendsTo}{' '}
                <CaseLink code={appendsTo} onSelect={onSelect} />
              </p>
            ) : null}
            {additions.length ? (
              <div className="rail-addition">
                <p>{s.addedLater(additions.length)}</p>
                <ul className="rail-chips">
                  {additions.map((code) => (
                    <li key={code}>
                      <CaseLink code={code} onSelect={onSelect} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="rail-hint">{s.additionsHelp}</p>
          </RailSection>
        ) : null}
        <RailSection title={s.contact}>
          {channels.length ? (
            <ul className="rail-chips">
              {channels.map((c) => (
                <li key={c} className="rail-channel">
                  {CHANNEL_LABEL[locale][c]}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rail-muted">{s.noContact}</p>
          )}
        </RailSection>
        <RecordingsSection item={item} onShow={() => onTab('evidence')} />
        <RailSection title={s.groups}>
          <GroupsEditor item={item} />
        </RailSection>
        <RailSection title={s.identity}>
          <IdentityBlock item={item} identity={identity} onShow={onShowIdentity} />
        </RailSection>
        <RailSection title={s.related}>
          <RelatedSummary related={related} onSelect={onSelect} onShowAll={() => onTab('related')} />
        </RailSection>
        <RailSection title={s.activity}>
          <RecentActivity state={audit.state} reload={audit.reload} onShowAll={() => onTab('audit')} />
        </RailSection>
      </div>
    </aside>
  );
}

function RailSection({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={className ? `rail-sec ${className}` : 'rail-sec'} aria-labelledby={id}>
      <h2 id={id} className="rail-h">
        {title}
      </h2>
      {children}
    </section>
  );
}

function CaseLink({ code, onSelect }: { code: string; onSelect(code: string): void }) {
  const s = useStrings(S);
  return (
    <button type="button" className="rail-code-link num" onClick={() => onSelect(code)} aria-label={s.openCase(code)}>
      {code}
      <Icon name="arrow" small />
    </button>
  );
}

/** How many of the person's voice recordings still have no text, on the phone or from staff. */
function RecordingsSection({ item, onShow }: { item: OpenedCase; onShow(): void }) {
  const s = useStrings(S);
  const { saved } = useTranscripts();
  const recordings = item.testimony.evidence.filter((e) => e.recording);
  if (!recordings.length) return null;
  const pending = recordings.filter((e) => e.recording?.transcription === 'pending' && !saved[e.uploadId]?.text.trim()).length;
  return (
    <RailSection title={s.transcriptsRail}>
      <div className="rail-stack">
        <p className={pending ? 'rail-hint' : 'rail-muted'}>
          {pending ? <Icon name="clock" small /> : null}
          {s.recordingsSummary(recordings.length, pending)}
        </p>
        <button type="button" className="case-link" onClick={onShow}>
          {s.showRecordings}
        </button>
      </div>
    </RailSection>
  );
}

function GroupsEditor({ item }: { item: OpenedCase }) {
  const { cases, saveWork } = useAdmin();
  const s = useStrings(S);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const listId = useId();
  const inputId = useId();
  const groups = item.work.groups;
  const suggestions = groupSuggestions(cases, groups);

  const save = async (next: string[]) => {
    setBusy(true);
    setError(false);
    try {
      await saveWork(item.code, { ...item.work, groups: next });
      setName('');
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rail-stack">
      {groups.length ? (
        <ul className="rail-chips">
          {groups.map((g) => (
            <li key={g} className="chip rail-group">
              <span className="rail-group-name">{g}</span>
              <button type="button" disabled={busy} onClick={() => save(groups.filter((x) => x !== g))}>
                <Icon name="close" small label={s.removeGroup(g)} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rail-muted">{s.noGroups}</p>
      )}
      <form
        className="rail-group-add"
        onSubmit={(e) => {
          e.preventDefault();
          const next = withGroup(item.work, name).groups;
          if (next !== groups) void save(next);
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          {s.groupPlaceholder}
        </label>
        <input
          id={inputId}
          className="field rail-input"
          list={listId}
          maxLength={120}
          placeholder={s.groupPlaceholder}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <datalist id={listId}>
          {suggestions.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
        <button type="submit" className="btn btn-quiet case-btn-sm" disabled={busy || !name.trim()}>
          <Icon name="plus" small />
          {busy ? s.saving : s.addGroup}
        </button>
      </form>
      {error ? (
        <p className="case-error" role="alert">
          <Icon name="alert" small />
          {s.error}
        </p>
      ) : null}
    </div>
  );
}
