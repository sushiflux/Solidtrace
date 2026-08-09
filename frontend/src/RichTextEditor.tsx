import { useRef, useEffect } from 'react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

const COLORS = ['#e2e8f0', '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#a855f7'];

// Bewusst minimal gehalten ("ganz leicht"): contentEditable + document.execCommand statt einer
// vollen Editor-Bibliothek. execCommand ist als Web-API zwar als Legacy markiert, wird aber von
// allen gaengigen Browsern weiterhin unterstuetzt und reicht fuer Fett/Kursiv/Durchgestrichen/
// Liste/Textfarbe voellig aus. Angezeigt wird das Ergebnis nur ueber sanitizeHtml() (siehe
// ProjectView.tsx), nie direkt roh - execCommand-Output allein ist kein Sicherheitsgarant.
export default function RichTextEditor({ value, onChange, placeholder }: RichTextEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isEmpty = !value || value === '<br>';

  // Nur beim ersten Rendern befuellen, damit React dem Browser beim Tippen nicht staendig den
  // Cursor zuruecksetzt (kontrolliertes contentEditable ist notorisch fummelig).
  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value || '';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exec = (command: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    if (ref.current) onChange(ref.current.innerHTML);
  };

  const ToolbarButton = ({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) => (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      style={{
        padding: '0.35rem 0.55rem',
        background: 'rgba(255,255,255,0.05)',
        border: '1px solid var(--glass-border)',
        borderRadius: '0.3rem',
        color: '#e2e8f0',
        fontSize: '0.8rem',
        lineHeight: 1,
        cursor: 'pointer'
      }}
    >
      {children}
    </button>
  );

  return (
    <div style={{ border: '1px solid var(--glass-border)', borderRadius: '0.375rem', overflow: 'hidden', background: 'rgba(0,0,0,0.3)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.4rem', borderBottom: '1px solid var(--glass-border)', background: 'rgba(255,255,255,0.02)', flexWrap: 'wrap' }}>
        <ToolbarButton title="Fett" onClick={() => exec('bold')}><strong>F</strong></ToolbarButton>
        <ToolbarButton title="Kursiv" onClick={() => exec('italic')}><em>K</em></ToolbarButton>
        <ToolbarButton title="Durchgestrichen" onClick={() => exec('strikeThrough')}><s>D</s></ToolbarButton>
        <ToolbarButton title="Aufzählungsliste" onClick={() => exec('insertUnorderedList')}>☰</ToolbarButton>

        <div style={{ width: '1px', height: '20px', background: 'var(--glass-border)', margin: '0 0.2rem' }} />

        <span style={{ fontSize: '0.75rem', color: '#64748b', marginRight: '0.1rem' }}>Farbe:</span>
        {COLORS.map(c => (
          <button
            key={c}
            type="button"
            title={c}
            onMouseDown={(e) => { e.preventDefault(); exec('foreColor', c); }}
            style={{ width: '18px', height: '18px', borderRadius: '50%', background: c, border: '1px solid rgba(255,255,255,0.3)', cursor: 'pointer', padding: 0 }}
          />
        ))}
      </div>

      <div style={{ position: 'relative' }}>
        {isEmpty && placeholder && (
          <div style={{ position: 'absolute', top: '0.65rem', left: '0.75rem', color: '#64748b', fontSize: '0.9rem', pointerEvents: 'none' }}>
            {placeholder}
          </div>
        )}
        <div
          ref={ref}
          className="rich-text-editor-content"
          contentEditable
          onInput={() => ref.current && onChange(ref.current.innerHTML)}
          style={{ minHeight: '4.5rem', padding: '0.65rem 0.75rem', fontSize: '0.9rem', outline: 'none', color: '#e2e8f0' }}
        />
      </div>
    </div>
  );
}
