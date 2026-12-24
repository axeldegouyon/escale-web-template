import { EscaleError, type EscaleClient, type Schemas } from '@escale/sdk';
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAction, type Action } from '../../shared/src/hooks.ts';
import { useI18n } from '../../shared/src/i18n.tsx';
import type { Mode } from '../../shared/src/theme.ts';
import { Button, Dialog, ErrorNote, TextField } from '../../shared/src/ui.tsx';

export type Me = Schemas['Me'];

export interface AdminSession {
  client: EscaleClient;
  me: Me;
  config: Schemas['PublicConfig'];
  isAdmin: boolean;
  mode: Mode;
  onMode: (mode: Mode) => void;
  onMe: (me: Me) => void;
  signOut: () => void;
  /** Asks for the password again. The answer tells whether the person gave it. */
  stepUp: () => Promise<boolean>;
}

const SessionContext = createContext<AdminSession | null>(null);

export function useSession(): AdminSession {
  const session = useContext(SessionContext);
  if (!session) throw new Error('No session');
  return session;
}

/** Gives the session to the screens, and shows the window that asks for a new proof of identity. */
export function SessionProvider(
  props: Omit<AdminSession, 'stepUp' | 'isAdmin'> & { children: ReactNode },
): ReactNode {
  const { children, client, me, config, mode, onMode, onMe, signOut } = props;
  const [asking, setAsking] = useState(false);
  const waiting = useRef<((proved: boolean) => void) | null>(null);
  const session = useMemo<AdminSession>(
    () => ({
      ...{ client, me, config, mode, onMode, onMe, signOut },
      isAdmin: me.role === 'admin',
      stepUp: () =>
        new Promise((resolve) => {
          waiting.current?.(false);
          waiting.current = resolve;
          setAsking(true);
        }),
    }),
    [client, me, config, mode, onMode, onMe, signOut],
  );
  const finish = (proved: boolean): void => {
    setAsking(false);
    waiting.current?.(proved);
    waiting.current = null;
  };
  return (
    <SessionContext value={session}>
      {children}
      {asking && <StepUpDialog client={client} me={me} onEnd={finish} />}
    </SessionContext>
  );
}

function StepUpDialog(props: {
  client: EscaleClient;
  me: Me;
  onEnd: (proved: boolean) => void;
}): ReactNode {
  const { client, me, onEnd } = props;
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const prove = useAction(async () => {
    await client.stepUp({ password, ...(me.totpEnabled ? { totp: code } : {}) });
    onEnd(true);
  });
  return (
    <Dialog title={t('Confirm that it is you')} onClose={() => onEnd(false)}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void prove.run();
        }}
      >
        <p>{t('This change matters: give your password again.')}</p>
        <TextField
          label={t('Password')}
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          value={password}
          onText={setPassword}
        />
        {me.totpEnabled && <CodeField value={code} onValue={setCode} />}
        <ErrorNote error={prove.error} />
        <Button kind="primary" type="submit" busy={prove.busy}>
          {t('Continue')}
        </Button>
      </form>
    </Dialog>
  );
}

/** The six digits of an authenticator app. */
export function CodeField(props: { value: string; onValue: (code: string) => void }): ReactNode {
  const { t } = useI18n();
  return (
    <TextField
      label={t('Code of your authenticator app')}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      required
      value={props.value}
      onText={props.onValue}
    />
  );
}

/** Runs a change, a second time after a new proof of identity when the server asks for one. */
export function useChange<Args extends unknown[]>(
  change: (...args: Args) => Promise<unknown>,
): Action<Args> {
  const { stepUp } = useSession();
  return useAction(async (...args: Args) => {
    try {
      await change(...args);
    } catch (error) {
      const needsProof = error instanceof EscaleError && error.code === 'step_up_required';
      if (!needsProof || !(await stepUp())) throw error;
      await change(...args);
    }
  });
}
