/** One callable invocation. Implementations throw ApiError for every refusal. */
import type { CallableName } from './types';

export interface Transport {
  call(name: CallableName, input: unknown): Promise<unknown>;
}
