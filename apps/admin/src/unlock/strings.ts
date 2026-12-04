import type { KeyRole } from '@legalpuente/schema';

const UNSUPPORTED_ES =
  'Este navegador no puede abrir los casos con una passkey. Use Chrome o Safari actualizados con una passkey de Apple (iCloud) o de Google. Algunas llaves de seguridad y gestores de contraseñas no pueden generar las claves que hacen falta.';
const UNSUPPORTED_EN =
  'This browser cannot open the cases with a passkey. Use an up-to-date Chrome or Safari with an Apple (iCloud) or Google passkey. Some security keys and password managers cannot derive the keys this needs.';

const MISMATCH_ES =
  'El servidor muestra una llave distinta de la que abre su passkey. No dé ni pida acceso y avise al equipo: alguien pudo alterar el portal.';
const MISMATCH_EN =
  'The server shows a different key from the one your passkey opens. Do not grant or ask for access, and tell the team: someone may have tampered with the portal.';
const NOT_AUTHORIZED_ES =
  'Su cuenta no está autorizada para guardar esta llave. La primera vez solo puede hacerlo la persona responsable de las llaves; luego ella le da acceso desde Equipo.';
const NOT_AUTHORIZED_EN =
  'Your account is not authorized to save this key. The first time, only the person responsible for the keys can do it; they then grant you access from Team.';
const VERIFY_NOTE_ES = 'Se le pedirá su passkey para confirmar que la llave es suya.';
const VERIFY_NOTE_EN = 'You will be asked for your passkey to confirm the key is yours.';

export const S = {
  es: {
    title: 'Abrir los casos',
    loading: 'Comprobando su passkey…',
    loadError: 'No se pudo consultar su passkey. Revise su conexión e inténtelo de nuevo.',
    retry: 'Reintentar',
    unlock: 'Desbloquear con passkey',
    unlocking: 'Esperando la passkey…',
    unlockHelp: 'Touch ID, Face ID o la llave de seguridad que usó al configurarla.',
    enrollBody: [
      'Los casos llegan cifrados. Su llave queda cifrada en el servidor y solo su passkey puede abrirla.',
      'Se configura una sola vez por persona.',
    ],
    enroll: 'Configurar mi passkey',
    enrolling: 'Creando la passkey…',
    waitingTitle: 'Su passkey está lista. Falta que alguien del equipo con acceso se lo dé.',
    waitingTell: 'Dígale este correo a quien ya tenga acceso:',
    waitingStamp: 'En espera',
    myCode: 'Su código de verificación:',
    myCodeHelp: 'Quien le dé acceso le pedirá que lo confirme por otro medio.',
    showCode: 'Mostrar mi código de verificación',
    verifying: 'Esperando la passkey…',
    setupVerify: 'Confirmar con mi passkey',
    verifyNote: VERIFY_NOTE_ES,
    memoryNote:
      'Las llaves se quedan solo en la memoria de esta pestaña: se borran al cerrarla, al bloquear o tras 15 minutos sin actividad.',
    recoverySummary: 'Recuperar las llaves con el kit de recuperación',
    setupBody:
      'Solo para emergencias, cuando nadie del equipo puede desbloquear con su passkey. Escriba la frase de recuperación y elija el archivo del kit (o los archivos de llave). Las llaves se guardan cifradas para su passkey y se abren los casos.',
    passphrase: 'Frase de recuperación',
    setupPick: 'Elegir el kit o los archivos de llave',
    setupSaving: 'Guardando en su passkey…',
    identitySaved: 'La llave de identidad quedó guardada en su passkey. Se abrirá junto con la de testimonios.',
    redoAsk: 'Configurar de nuevo',
    redoWarn:
      'Se creará una passkey nueva. Perderá el acceso que tiene ahora hasta que alguien del equipo se lo dé otra vez.',
    redoConfirm: 'Sí, configurar de nuevo',
    cancel: 'Cancelar',
    library: 'Consultar la biblioteca documental sin abrir casos',
    notice: {
      cancelled: 'Se canceló. Puede intentarlo de nuevo cuando quiera.',
      wrong_passkey:
        'Esa passkey no es la que tiene registrada para este portal. Puede que la haya creado en otro dispositivo o en otro perfil del navegador: use esa, o configure una nueva.',
      stale:
        'Su passkey funciona, pero el acceso guardado era para una passkey anterior y ya no abre la llave. Pida a alguien del equipo con acceso que se lo dé otra vez.',
      unsupported: UNSUPPORTED_ES,
      mismatch: MISMATCH_ES,
      not_a_holder: NOT_AUTHORIZED_ES,
      failed: 'No se pudo usar la passkey. Inténtelo de nuevo.',
      not_a_key_file: 'Ese archivo no es una llave de LegalPuente.',
      unusable_key: 'La llave está dañada o incompleta.',
      wrong_passphrase: 'Esa frase no abre este kit. Revísela e inténtelo de nuevo.',
      wrong_role: 'Falta la llave de testimonios. Elíjala (puede elegirla junto con la de identidad).',
      unreachable: 'No se pudo conectar con el servidor. Revise su conexión e inténtelo de nuevo.',
      error: 'No se pudo completar. Inténtelo de nuevo.',
    } as Record<string, string>,
    unsupported: UNSUPPORTED_ES,
  },
  en: {
    title: 'Open the cases',
    loading: 'Checking your passkey…',
    loadError: 'Could not check your passkey. Check your connection and try again.',
    retry: 'Try again',
    unlock: 'Unlock with passkey',
    unlocking: 'Waiting for the passkey…',
    unlockHelp: 'Touch ID, Face ID or the security key you used when you set it up.',
    enrollBody: [
      'Cases arrive encrypted. Your key stays encrypted on the server and only your passkey can open it.',
      'Each person sets this up once.',
    ],
    enroll: 'Set up my passkey',
    enrolling: 'Creating the passkey…',
    waitingTitle: 'Your passkey is ready. Someone on the team with access still has to grant it to you.',
    waitingTell: 'Give this email to someone who already has access:',
    waitingStamp: 'Waiting',
    myCode: 'Your verification code:',
    myCodeHelp: 'Whoever grants you access will ask you to confirm it some other way.',
    showCode: 'Show my verification code',
    verifying: 'Waiting for the passkey…',
    setupVerify: 'Confirm with my passkey',
    verifyNote: VERIFY_NOTE_EN,
    memoryNote: 'Keys stay only in this tab’s memory: they are erased when you close it, lock, or after 15 minutes without activity.',
    recoverySummary: 'Restore the keys from the recovery kit',
    setupBody:
      'For emergencies only, when no one on the team can unlock with their passkey. Type the recovery passphrase and choose the kit file (or the key files). The keys are saved encrypted for your passkey and the cases open.',
    passphrase: 'Recovery passphrase',
    setupPick: 'Choose the kit or key files',
    setupSaving: 'Saving to your passkey…',
    identitySaved: 'The identity key is saved to your passkey. It will open together with the testimony key.',
    redoAsk: 'Set up again',
    redoWarn: 'This creates a new passkey. You lose the access you have now until someone on the team grants it again.',
    redoConfirm: 'Yes, set up again',
    cancel: 'Cancel',
    library: 'Search the documentary library without opening cases',
    notice: {
      cancelled: 'Cancelled. You can try again whenever you like.',
      wrong_passkey:
        'That passkey is not the one on file for this portal. You may have created it on another device or browser profile: use that one, or set up a new one.',
      stale:
        'Your passkey works, but the saved access was for an earlier passkey and no longer opens the key. Ask someone on the team with access to grant it again.',
      unsupported: UNSUPPORTED_EN,
      mismatch: MISMATCH_EN,
      not_a_holder: NOT_AUTHORIZED_EN,
      failed: 'Could not use the passkey. Try again.',
      not_a_key_file: 'That file is not a LegalPuente key.',
      unusable_key: 'The key is damaged or incomplete.',
      wrong_passphrase: 'That passphrase does not open this kit. Check it and try again.',
      wrong_role: 'The testimony key is missing. Choose it (you can choose it together with the identity key).',
      unreachable: 'Could not reach the server. Check your connection and try again.',
      error: 'Could not finish. Try again.',
    } as Record<string, string>,
    unsupported: UNSUPPORTED_EN,
  },
};

export const ROLE_LABEL: Record<'es' | 'en', Record<KeyRole, string>> = {
  es: { testimony: 'Casos', identity: 'Identidades' },
  en: { testimony: 'Cases', identity: 'Identities' },
};

export const BANNER = {
  es: {
    unsaved: (roles: string) => `${roles}: abierta desde un archivo y todavía no guardada en su passkey.`,
    save: 'Guardar en mi passkey',
    saving: 'Guardando…',
    saved: 'Guardada en su passkey. Ya no necesita el archivo de la llave en esta computadora.',
    dismiss: 'Entendido',
    failed: 'No se pudo guardar. Inténtelo de nuevo.',
    verifyNote: VERIFY_NOTE_ES,
    notAuthorized: NOT_AUTHORIZED_ES,
    mismatch: MISMATCH_ES,
  },
  en: {
    unsaved: (roles: string) => `${roles}: opened from a file and not saved to your passkey yet.`,
    save: 'Save to my passkey',
    saving: 'Saving…',
    saved: 'Saved to your passkey. You no longer need the key file on this computer.',
    dismiss: 'Got it',
    failed: 'Could not save. Try again.',
    verifyNote: VERIFY_NOTE_EN,
    notAuthorized: NOT_AUTHORIZED_EN,
    mismatch: MISMATCH_EN,
  },
};

export const TEAM = {
  es: {
    title: 'Equipo',
    lead: 'Cada persona configura su passkey una vez. Quien tiene una llave abierta puede dársela a otra persona: se cifra para la passkey de esa persona y el servidor no puede leerla.',
    revokeNote:
      'Quitar el acceso impide desbloqueos futuros, pero quien ya abrió la llave pudo haberla guardado. Para cortar el acceso de verdad hay que cambiar las llaves (docs/security.md).',
    loading: 'Cargando el equipo…',
    loadError: 'No se pudo cargar el equipo. Revise su conexión e inténtelo de nuevo.',
    retry: 'Reintentar',
    refresh: 'Actualizar',
    empty: 'Nadie ha configurado su passkey todavía.',
    you: 'Usted',
    waiting: 'Esperando acceso',
    person: 'Persona',
    enrolledCol: 'Passkey',
    access: 'Acceso',
    actions: 'Acciones',
    withAccess: 'Con acceso',
    count: (people: number, waiting: number) =>
      `${people} ${people === 1 ? 'persona' : 'personas'}${waiting ? ` · ${waiting} esperando acceso` : ''}`,
    code: 'Código de verificación',
    grantedBy: (who: string, date: string) => `por ${who}, ${date}`,
    grant: (role: string) => `Dar acceso a ${role}`,
    grantNeedsKey: (role: string) => `Para dar acceso a ${role}, primero desbloquee esa llave en esta sesión.`,
    confirmGrant: (email: string) =>
      `Confirme con ${email}, por un canal que no sea este portal (en persona, llamada o Signal), que su código es:`,
    confirmChecked: 'Lo confirmé',
    confirmGrantGo: 'Dar acceso',
    codePending: 'Calculando el código…',
    showCode: 'Mostrar mi código de verificación',
    verifyNote: VERIFY_NOTE_ES,
    mismatch: MISMATCH_ES,
    notAuthorized: NOT_AUTHORIZED_ES,
    revoke: 'Quitar',
    revokeLabel: (role: string) => `Quitar el acceso a ${role}`,
    revokeAsk: (role: string, email: string) => `¿Quitar el acceso a ${role} a ${email}?`,
    revokeGo: 'Sí, quitar',
    remove: 'Quitar del equipo',
    removeAsk: (email: string) => `¿Quitar a ${email} del equipo? Se borran su passkey y todos sus accesos.`,
    removeGo: 'Sí, quitar del equipo',
    cancel: 'Cancelar',
    errors: {
      not_a_holder:
        'No tiene autorización para este cambio. Hace falta que alguien del equipo le haya dado esa llave; para quitar a alguien del equipo, todas las que esa persona tiene.',
      key_admin: 'El acceso de una persona responsable de las llaves solo lo puede cambiar otra persona responsable de las llaves.',
      not_enrolled: 'Esa persona ya no tiene passkey configurada. Se actualizó la lista.',
      wrong_recipient: 'Esa persona configuró una passkey nueva. Se actualizó la lista: confirme su código nuevo e inténtelo otra vez.',
      unreachable: 'No se pudo conectar con el servidor. Revise su conexión e inténtelo de nuevo.',
      error: 'No se pudo completar. Inténtelo de nuevo.',
      mismatch: MISMATCH_ES,
      cancelled: 'Se canceló. Puede intentarlo de nuevo cuando quiera.',
      wrong_passkey: 'Esa passkey no es la que tiene registrada para este portal. Use la que configuró.',
    } as Record<string, string>,
    activity: 'Actividad reciente',
    activityEmpty: 'Todavía no hay cambios de acceso.',
    activityError: 'No se pudo cargar la actividad.',
    when: 'Cuándo',
    who: 'Quién',
    what: 'Qué',
    whom: 'A quién',
    key: 'Llave',
  },
  en: {
    title: 'Team',
    lead: 'Each person sets up their passkey once. Whoever has a key open can grant it to someone else: it is encrypted for that person’s passkey and the server cannot read it.',
    revokeNote:
      'Removing access stops future unlocks, but someone who already opened the key could have kept it. A real cut-off means rotating the keys (docs/security.md).',
    loading: 'Loading the team…',
    loadError: 'Could not load the team. Check your connection and try again.',
    retry: 'Try again',
    refresh: 'Refresh',
    empty: 'Nobody has set up a passkey yet.',
    you: 'You',
    waiting: 'Waiting for access',
    person: 'Person',
    enrolledCol: 'Passkey',
    access: 'Access',
    actions: 'Actions',
    withAccess: 'With access',
    count: (people: number, waiting: number) =>
      `${people} ${people === 1 ? 'person' : 'people'}${waiting ? ` · ${waiting} waiting for access` : ''}`,
    code: 'Verification code',
    grantedBy: (who: string, date: string) => `by ${who}, ${date}`,
    grant: (role: string) => `Grant ${role}`,
    grantNeedsKey: (role: string) => `To grant ${role}, unlock that key in this session first.`,
    confirmGrant: (email: string) =>
      `Confirm with ${email}, over a channel other than this portal (in person, a call or Signal), that their code is:`,
    confirmChecked: 'I confirmed it',
    confirmGrantGo: 'Grant access',
    codePending: 'Working out the code…',
    showCode: 'Show my verification code',
    verifyNote: VERIFY_NOTE_EN,
    mismatch: MISMATCH_EN,
    notAuthorized: NOT_AUTHORIZED_EN,
    revoke: 'Remove',
    revokeLabel: (role: string) => `Remove access to ${role}`,
    revokeAsk: (role: string, email: string) => `Remove ${email}’s access to ${role}?`,
    revokeGo: 'Yes, remove',
    remove: 'Remove from team',
    removeAsk: (email: string) => `Remove ${email} from the team? Their passkey and all their access are deleted.`,
    removeGo: 'Yes, remove from team',
    cancel: 'Cancel',
    errors: {
      not_a_holder:
        'You are not authorized for this change. Someone on the team must have given you that key; to remove someone from the team, every key that person has.',
      key_admin: 'Only another key admin can change a key admin’s access.',
      not_enrolled: 'That person no longer has a passkey set up. The list was refreshed.',
      wrong_recipient: 'That person set up a new passkey. The list was refreshed: confirm their new code and try again.',
      unreachable: 'Could not reach the server. Check your connection and try again.',
      error: 'Could not finish. Try again.',
      mismatch: MISMATCH_EN,
      cancelled: 'Cancelled. You can try again whenever you like.',
      wrong_passkey: 'That passkey is not the one on file for this portal. Use the one you set up.',
    } as Record<string, string>,
    activity: 'Recent activity',
    activityEmpty: 'No access changes yet.',
    activityError: 'Could not load the activity.',
    when: 'When',
    who: 'Who',
    what: 'What',
    whom: 'Whom',
    key: 'Key',
  },
};
