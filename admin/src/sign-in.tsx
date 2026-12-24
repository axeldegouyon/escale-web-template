import { EscaleError, type EscaleClient, type Schemas } from '@escale/sdk';
import { useState, type ReactNode } from 'react';
import { useAction } from '../../shared/src/hooks.ts';
import { useI18n } from '../../shared/src/i18n.tsx';
import { Button, ErrorNote, Note, TextField } from '../../shared/src/ui.tsx';
import { CodeField, type Me } from './session.tsx';

/** The box of the screens that come before the app. */
function Gate({ title, children }: { title: string; children: ReactNode }): ReactNode {
  return (
    <main className="gate">
      <div className="panel stack">
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}

/** Signs a staff member in, with a second factor when they have one. */
export function SignIn(props: { client: EscaleClient; onSession: (me: Me) => void }): ReactNode {
  const { client, onSession } = props;
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<'password' | 'code' | 'recovery'>('password');
  const [code, setCode] = useState('');
  const signIn = useAction(async () => {
    try {
      const factor =
        step === 'code' ? { totp: code } : step === 'recovery' ? { recoveryCode: code } : {};
      const { me } = await client.signInStaff({ email, password, ...factor });
      onSession(me);
    } catch (error) {
      if (error instanceof EscaleError && error.reason === 'totp_required') {
        setStep('code');
        return;
      }
      throw error;
    }
  });
  return (
    <Gate title={t('Sign in')}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void signIn.run();
        }}
      >
        {step === 'password' && (
          <>
            <TextField
              label={t('Email')}
              type="email"
              autoComplete="username"
              required
              value={email}
              onText={setEmail}
            />
            <TextField
              label={t('Password')}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onText={setPassword}
            />
          </>
        )}
        {step === 'code' && <CodeField value={code} onValue={setCode} />}
        {step === 'recovery' && (
          <TextField
            label={t('Recovery code')}
            hint={t('Each code works once.')}
            autoComplete="off"
            required
            value={code}
            onText={setCode}
          />
        )}
        <ErrorNote error={signIn.error} />
        <Button kind="primary" type="submit" busy={signIn.busy}>
          {t('Sign in')}
        </Button>
        {step === 'code' && (
          <Button
            kind="quiet"
            onClick={() => {
              setCode('');
              setStep('recovery');
            }}
          >
            {t('I lost my device')}
          </Button>
        )}
      </form>
    </Gate>
  );
}

/** Accepts the link of the first administrator, or of an invitation. */
export function AcceptInvitation(props: {
  client: EscaleClient;
  config: Schemas['PublicConfig'];
  token: string;
  isSetup: boolean;
  onSession: (me: Me) => void;
}): ReactNode {
  const { client, token, isSetup, onSession } = props;
  const { passwordMinLength } = props.config;
  const { t, language } = useI18n();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const accept = useAction(async () => {
    const { me } = await client.acceptInvitation({
      ...{ token, name, password, language },
      ...(isSetup ? { email } : {}),
    });
    onSession(me);
  });
  return (
    <Gate title={isSetup ? t('Create the first administrator') : t('Join the team')}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void accept.run();
        }}
      >
        <TextField
          label={t('Your name')}
          autoComplete="name"
          required
          maxLength={100}
          value={name}
          onText={setName}
        />
        {isSetup && (
          <TextField
            label={t('Email')}
            type="email"
            autoComplete="username"
            required
            value={email}
            onText={setEmail}
          />
        )}
        <TextField
          label={t('Password')}
          hint={t('{n} characters at least. A few words make a good one.', {
            n: passwordMinLength,
          })}
          type="password"
          autoComplete="new-password"
          required
          minLength={passwordMinLength}
          value={password}
          onText={setPassword}
        />
        <ErrorNote error={accept.error} />
        <Button kind="primary" type="submit" busy={accept.busy}>
          {t('Continue')}
        </Button>
      </form>
    </Gate>
  );
}

/** Turns the second factor on, and shows the recovery codes once. */
export function TotpEnrolment(props: { client: EscaleClient; onDone: () => void }): ReactNode {
  const { client, onDone } = props;
  const { t } = useI18n();
  const [secret, setSecret] = useState<{ secret: string; url: string } | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const begin = useAction(async () => setSecret(await client.call('startTotp')));
  const confirm = useAction(async () => {
    setCodes((await client.call('confirmTotp', { body: { code } })).recoveryCodes);
  });
  if (codes) {
    return (
      <div className="stack">
        <Note kind="good">{t('Two-factor login is on.')}</Note>
        <p>{t('Keep these recovery codes somewhere safe. They are shown once.')}</p>
        <pre tabIndex={0}>{codes.join('\n')}</pre>
        <Button kind="primary" onClick={onDone}>
          {t('I have kept them')}
        </Button>
      </div>
    );
  }
  if (!secret) {
    return (
      <div className="stack">
        <p>{t('An authenticator app gives a new code every 30 seconds.')}</p>
        <ErrorNote error={begin.error} />
        <Button kind="primary" busy={begin.busy} onClick={() => void begin.run()}>
          {t('Turn two-factor login on')}
        </Button>
      </div>
    );
  }
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        void confirm.run();
      }}
    >
      <p>
        <a href={secret.url}>{t('Open your authenticator app')}</a> {t('or type this key in it:')}
      </p>
      <pre tabIndex={0}>{secret.secret.replaceAll(/(.{4})/g, '$1 ').trim()}</pre>
      <CodeField value={code} onValue={setCode} />
      <ErrorNote error={confirm.error} />
      <Button kind="primary" type="submit" busy={confirm.busy}>
        {t('Continue')}
      </Button>
    </form>
  );
}

/** Shown when the instance asks every staff member for a second factor. */
export function MustEnrol(props: {
  client: EscaleClient;
  me: Schemas['Me'];
  onDone: () => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <Gate title={t('Protect your account')}>
      <p>{t('Your team asks for two-factor login.')}</p>
      <TotpEnrolment client={props.client} onDone={props.onDone} />
    </Gate>
  );
}
