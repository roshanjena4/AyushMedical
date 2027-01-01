/** Turns database and network errors into something the shop owner can act on. */
export function friendlyError(e: unknown): string {
  const err = (e ?? {}) as { code?: string; message?: string }
  const msg = err.message ?? ''
  if (!navigator.onLine || /failed to fetch|networkerror|load failed/i.test(msg)) return 'Could not reach the server. Check your internet. If you were saving, look in the list before you save again.'
  if (err.code === 'invalid_credentials') return 'The email or password is not correct.'
  if (err.code === 'over_email_send_rate_limit') return 'Too many emails were requested. Wait an hour and try again.'
  if (err.code === 'same_password') return 'The new password must be different from the old one.'
  if (err.code === 'weak_password') return 'This password is too weak. Use a longer one with letters and numbers.'
  if (err.code === '23505') {
    if (/daily_sales/.test(msg)) return 'Sales for this date are already saved. Edit that entry instead.'
    if (/purchases_agency_bill/.test(msg)) return 'This bill number is already saved for this agency.'
    if (/agencies_name/.test(msg)) return 'An agency with this name already exists.'
    if (/expense_categories/.test(msg)) return 'This category already exists.'
    return 'This entry already exists.'
  }
  if (err.code === '23503') return 'This is used by other entries, so it cannot be deleted.'
  if (/daily_sales_breakup/.test(msg)) return 'Cash and UPI must add up to the total sales.'
  if (/purchases_due_after_bill/.test(msg)) return 'The due date cannot be before the bill date.'
  if (/more than the bill amount/.test(msg)) return 'Payments for this bill would be more than the bill amount.'
  if (/more than the udhar total/.test(msg)) return 'The money received would be more than the total to get back.'
  if (/before the udhar was given/.test(msg)) return 'Money cannot be received before the date the udhar was given.'
  if (err.code === '42501') return 'Your login is not allowed to do this.'
  return msg || 'Something went wrong. Please try again.'
}
