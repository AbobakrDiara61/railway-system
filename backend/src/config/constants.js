// Allowed values for enum-like columns (PDF FR-09, FR-13, FR-14, FR-17, FR-20).
// The DB stores them as VARCHAR, so the API is what keeps them consistent.

export const ROLES = Object.freeze({
    PASSENGER:   'passenger',
    ADMIN:       'admin',
    SUPER_ADMIN: 'super_admin',
});
export const ADMIN_ROLES = [ROLES.ADMIN, ROLES.SUPER_ADMIN];

export const TRAIN_TYPES       = ['express', 'normal'];
export const TRAIN_STATUSES    = ['active', 'maintenance', 'delayed', 'inactive'];
// Trains that actually run: a delayed train still runs, maintenance/inactive do not.
export const RUNNING_TRAIN_STATUSES = ['active', 'delayed'];
export const CARRIAGE_CLASSES  = ['economy', 'business', 'first'];
export const JOURNEY_STATUSES  = ['scheduled', 'active', 'completed', 'cancelled'];
export const PAYMENT_METHODS   = ['credit_card', 'wallet', 'cash'];
export const PAYMENT_STATUSES  = ['pending', 'paid', 'cancelled', 'refunded'];
export const MAX_CARRIAGE_CAPACITY = 500;

export const OTP_TTL_MS            = 3 * 60 * 1000;   // FR-04: 3 minutes
export const PASSWORD_RESET_TTL_MS = 10 * 60 * 1000;
