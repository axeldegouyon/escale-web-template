import type { Schemas } from '@escale/sdk';
import { useRef, useState, type ReactNode } from 'react';
import { useAction } from '../../../../shared/src/hooks.ts';
import { useI18n } from '../../../../shared/src/i18n.tsx';
import { DEFAULT_COLORS } from '../../../../shared/src/theme.ts';
import {
  Button,
  Checkbox,
  ErrorNote,
  Note,
  Select,
  TextField,
} from '../../../../shared/src/ui.tsx';
import { useChange, useSession } from '../../session.tsx';

type Theme = Schemas['Theme'];
type Colors = Schemas['ThemeColors'];
const SIDES = ['light', 'dark'] as const;

/** The colours, the font and the logo. The server refuses colours that are hard to read. */
export function Look(): ReactNode {
  const { client, config } = useSession();
  const { t } = useI18n();
  const [theme, setTheme] = useState<Theme>(config.theme);
  const [saved, setSaved] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const save = useChange(async () => {
    const { colors, font, defaultMode } = theme;
    await client.call('updateTheme', { body: { colors, font, defaultMode } });
    setSaved(true);
  });
  const logo = useAction(async (picked: File | null) => {
    setTheme(
      picked
        ? await client.call('setLogo', { file: picked, fileName: picked.name })
        : await client.call('deleteLogo'),
    );
    setSaved(true);
  });
  const names: Record<keyof Colors, string> = {
    primary: t('Main colour'),
    onPrimary: t('Text on the main colour'),
    background: t('Background'),
    surface: t('Panels'),
    text: t('Text'),
  };
  const set = (changes: Partial<Theme>): void => {
    setTheme((old) => ({ ...old, ...changes }));
    setSaved(false);
  };
  const setSide = (side: 'light' | 'dark', colors: Colors | null): void => {
    const { [side]: _old, ...rest } = theme.colors;
    set({ colors: colors ? { ...rest, [side]: colors } : rest });
  };
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        void save.run();
      }}
    >
      <div className="columns">
        {SIDES.map((side) => {
          const colors = theme.colors[side];
          return (
            <section key={side} className="panel stack">
              <h2>{side === 'light' ? t('Light') : t('Dark')}</h2>
              <Checkbox
                label={t('My own colours')}
                checked={colors !== undefined}
                onValue={(own) => setSide(side, own ? DEFAULT_COLORS[side] : null)}
              />
              {colors &&
                (Object.keys(names) as (keyof Colors)[]).map((name) => (
                  <label key={name} className="color-row">
                    <input
                      type="color"
                      value={colors[name]}
                      onChange={(event) => setSide(side, { ...colors, [name]: event.target.value })}
                    />
                    {names[name]} <span className="muted">{colors[name]}</span>
                  </label>
                ))}
            </section>
          );
        })}
      </div>
      <section className="panel stack">
        <TextField
          label={t('Font')}
          hint={t('A font of the device. The page downloads none.')}
          maxLength={100}
          value={theme.font ?? ''}
          onText={(font) => set({ font: font.trim() === '' ? null : font })}
        />
        <Select
          label={t('Colours at the first visit')}
          value={theme.defaultMode}
          onValue={(defaultMode) => set({ defaultMode })}
          options={[
            { value: 'system', label: t('Those of the device') },
            { value: 'light', label: t('Light') },
            { value: 'dark', label: t('Dark') },
            { value: 'high_contrast', label: t('High contrast') },
          ]}
        />
      </section>
      <section className="panel stack">
        <h2>{t('Logo')}</h2>
        <p className="muted">
          {theme.hasLogo ? t('One is set.') : t('None yet.')} {t('PNG, JPEG or WebP.')}
        </p>
        <input
          ref={file}
          type="file"
          className="visually-hidden"
          tabIndex={-1}
          aria-label={t('Logo')}
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => void logo.run(event.target.files?.[0] ?? null)}
        />
        <div className="row">
          <Button busy={logo.busy} onClick={() => file.current?.click()}>
            {t('Choose a file')}
          </Button>
          {theme.hasLogo && (
            <Button disabled={logo.busy} onClick={() => void logo.run(null)}>
              {t('Remove it')}
            </Button>
          )}
        </div>
        <ErrorNote error={logo.error} />
      </section>
      <ErrorNote error={save.error} />
      {saved && <Note kind="good">{t('Saved. Load the page again to see it everywhere.')}</Note>}
      <div className="row">
        <Button kind="primary" type="submit" busy={save.busy}>
          {t('Save')}
        </Button>
      </div>
    </form>
  );
}
