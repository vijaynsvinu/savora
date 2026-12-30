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
  'errors.menu.not_empty':
    'The menu already has dishes. The sample is only for an empty menu.',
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
  'errors.import.not_excel': 'This is not an Excel file (.xlsx).',
  'errors.import.too_big': 'This file holds too much to import.',
  'errors.import.too_many_rows':
    'One upload takes at most 500 rows, counted across Dishes, Sizes and Prices.',
  'errors.import.missing_columns':
    'The sheet needs columns headed Name, Category and Price.',
  'errors.import.expired':
    'This check is too old or was replaced. Upload the sheet again.',
  'errors.import.stale':
    'The menu changed since the sheet was checked. Check it again.',
  'errors.dish.unavailable':
    'This dish is sold out right now. Pick another, or ask the kitchen.',
  'errors.dish.not_served_now': 'This dish is not served at this time.',
  'errors.tax_rate.in_use':
    'Dishes or combos still use this GST rate. Change their rate first.',
  'errors.setup.not_ready':
    'Setup is not complete yet. Finish the steps that are still open.',
  'errors.layout.changed':
    'Someone else changed the floor plan. Reload it and make your changes again.',
  'errors.table.in_use': 'A table with guests cannot be removed.',
  'errors.printer.in_use':
    'A station still prints on this printer. Change the station first.',
  'errors.station.in_use':
    'Dishes are still cooked at this station. Move them to another station first.',
  'errors.shift.already_open': 'A shift is already open.',
  'errors.shift.not_open': 'Start the shift before making a bill.',
  'errors.table.occupied': 'This table already has a bill.',
  'errors.order.no_table': 'This bill is not at a table.',
  'errors.order.moved': 'This party has already moved to another table.',
  'errors.bill.already_cancelled': 'This bill is already cancelled.',
  'errors.cancel.needs_approval': 'Cancelling a bill needs a manager.',
  'errors.cancel.reason_unknown': 'Pick a reason from the list.',
  'errors.discount.needs_approval': 'This needs a manager.',
  'errors.discount.over_limit': 'This is more than they can give.',
  'errors.discount.too_large':
    'The discount is more than the amount it comes off.',
  'errors.discount.remove_first':
    'The discount would be too large. Remove it first.',
  'errors.order.delivery_needs_phone':
    'A delivery bill keeps its phone number. Change it instead.',
  'errors.order.closed': 'This bill is already closed.',
  'errors.order.not_open': 'This bill is already on hold.',
  'errors.order.not_held': 'This bill is not on hold.',
  'errors.order.held': 'Resume this bill first.',
  'errors.order.empty': 'This bill has no dishes.',
  'errors.order.unsent_items': 'Send the dishes to the kitchen first.',
  'errors.order.no_customer': 'Add the customer to this bill first.',
  'errors.points.off': 'Customer points are turned off.',
  'errors.points.too_few': 'There are not enough points to use.',
  'errors.points.bill_too_small': 'This bill is too small to use points.',
  'errors.payment.amount_mismatch': 'The payment does not match the total.',
  'errors.bill.number_too_long':
    'The bill number is too long. Shorten its format in Settings.',
  'errors.branch.fssai_missing':
    'Add the FSSAI number in the business settings first.',
  'errors.line.sent': 'This dish has already gone to the kitchen.',
  'errors.service_style.not_allowed':
    'The service style does not offer this kind of bill.',
  'errors.service_style.open_tables':
    'Close the open table bills before turning tables off.',
  'errors.request.not_found': 'We could not find that.',
  'errors.request.conflict':
    'Someone else changed this. Please check and try again.',
  'errors.request.id_reused':
    'This was already sent with different details. Start the change again.',
  'errors.server.internal': 'Something went wrong. Please try again.',
} as const;

export type TTranslationKey = keyof typeof en;
