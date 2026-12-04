import type { ApiFailure } from '@/entities/apiFailure';

export type ToFailureResponse = (failure: ApiFailure) => Response;

export type ToSuccessResponse = (response: {
  readonly body: unknown;
  readonly status: number;
}) => Response;
