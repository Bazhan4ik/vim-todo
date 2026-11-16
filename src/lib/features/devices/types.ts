export interface DeviceIdentity {
	/** True once this browser has been approved at /trust. */
	trusted: boolean;
}

/**
 * What a request is trying to do, for the purposes of write limits.
 * `admin` actions are never available to unrecognized devices.
 */
export type GuardAction = 'create' | 'delete' | 'edit' | 'admin';
