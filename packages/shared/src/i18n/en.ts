// English is the first language. Every other language file has the same keys.
// Keys are `area.name`. Server error codes use `errors.<code>`.
export const en = {
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.back': 'Back',
  'common.retry': 'Try again',
  'common.offline': 'Offline',
  'errors.validation.failed': 'Some details are not valid.',
  'errors.auth.unauthorized': 'Please sign in.',
  'errors.auth.forbidden': 'You are not allowed to do this.',
  'errors.auth.invalid_pin': 'That PIN is not correct.',
  'errors.auth.invalid_credentials': 'The username or password is not correct.',
  'errors.auth.pin_locked':
    'Too many wrong PINs. Try again in {minutes} minutes.',
  'errors.auth.device_pin_locked':
    'Too many wrong PINs on this device. Try again in {minutes} minutes, or sign in on another device.',
  'errors.rate.too_many_tries':
    'Too many tries. Try again in {minutes} minutes.',
  'errors.device.not_approved':
    'This device is not approved. Ask the owner to approve it.',
  'errors.device.code_invalid':
    'That code is not valid or has run out. Make a new code on the main computer.',
  'errors.setting.unknown': 'We do not know that setting.',
  'errors.setting.changed_elsewhere':
    'Someone else saved this setting. Check their change and try again.',
  'errors.setting.numbering_locked':
    'Bills already have numbers, so the yearly restart cannot change. It would repeat numbers that are already on bills.',
  'errors.setup.done': 'Setup is finished. Sign in to change settings.',
  'errors.setup.code_invalid':
    'The setup code is wrong. It is on the screen of the main computer where the server started.',
  'errors.setup.restaurant_first': 'Fill in your restaurant first.',
  'errors.menu.code_taken':
    'Another dish already has that short code. Use a different one.',
  'errors.menu.category_not_empty':
    'This category still has dishes, combos or sub-categories. Move them first.',
  'errors.menu.category_cycle':
    'A category cannot go inside itself, or deeper than {depth} levels.',
  'errors.menu.unknown_reference':
    'Something you picked does not exist any more. Pick it again.',
  'errors.menu.photo_invalid':
    'That picture could not be used. Send a JPEG, PNG or WebP photo.',
  'errors.menu.used_in_combo':
    'These combos still use it: {combos}. Take it out of them first.',
  'errors.menu.is_combo':
    'This is a combo. Change it on the Combos page. A combo has no add-on groups.',
  'errors.menu.combo_in_combo': 'A combo cannot be put inside a combo.',
  'errors.dish.unavailable':
    'This dish is sold out right now. Pick another, or ask the kitchen.',
  'errors.dish.not_served_now': 'This dish is not served at this time.',
  'errors.tax_rate.in_use':
    'Dishes or combos still use this GST rate. Change their rate first.',
  'errors.setup.not_ready':
    'Setup is not complete yet. Finish the steps that are still open.',
  'errors.request.not_found': 'We could not find that.',
  'errors.request.conflict':
    'Someone else changed this. Please check and try again.',
  'errors.request.id_reused':
    'This was already sent with different details. Start the change again.',
  'errors.server.internal': 'Something went wrong. Please try again.',
} as const;

export type TTranslationKey = keyof typeof en;
