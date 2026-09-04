/** RFC-7807 problem details envelope — never expose raw errors to clients. */
export interface ApiError {
  type: string;
  title: string;
  status: number;
  /** Machine-readable, stable error code (e.g. `AUTH_INVALID_OTP`). */
  code: string;
  /** Human-readable detail for the client. */
  detail: string;
  /** Optional field-level errors keyed by field name. */
  errors?: Record<string, string[]>;
}

export interface Page<T> {
  items: T[];
  /** Cursor to request the next page (null when no more results). */
  nextCursor: string | null;
  total?: number;
}

export interface ApiResponse<T> {
  data: T;
}

export interface ApiErrorResponse {
  error: ApiError;
}

export interface SearchResult {
  type: 'creator' | 'live' | 'category';
  id: string;
  title: string;
  subtitle?: string;
  imageUrl?: string | null;
}
