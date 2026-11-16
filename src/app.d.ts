import type { DeviceIdentity } from '#lib/features/devices/types.ts';

declare global {
	namespace App {
		interface Error {
			message: string;
			code?: string;
		}
		interface Locals {
			device: DeviceIdentity;
		}
	}
}

export {};
