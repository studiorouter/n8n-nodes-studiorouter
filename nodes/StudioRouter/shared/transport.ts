import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export const BASE_URL = 'https://api.studiorouter.com';

interface ApiError {
	code?: string;
	message?: string;
	param?: string;
}

interface ApiResponse<T> {
	statusCode: number;
	body: T;
}

interface Page<T> {
	data: T[];
	next_cursor?: string | null;
}

export async function apiRequestFull<T>(
	context: IExecuteFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	path: string,
	options: Partial<IHttpRequestOptions> = {},
): Promise<ApiResponse<T>> {
	let response: ApiResponse<T & { error?: ApiError }>;
	try {
		response = await context.helpers.httpRequestWithAuthentication.call(
			context,
			'studioRouterApi',
			{
				method,
				url: `${BASE_URL}${path}`,
				json: true,
				returnFullResponse: true,
				ignoreHttpStatusErrors: true,
				...options,
			},
		);
	} catch (error) {
		throw new NodeApiError(context.getNode(), error as JsonObject);
	}

	if (response.statusCode >= 400) {
		const error = response.body?.error ?? {};
		throw new NodeApiError(context.getNode(), { ...error } as JsonObject, {
			message: error.message ?? `Studio Router answered with status ${response.statusCode}`,
			httpCode: String(response.statusCode),
		});
	}
	return response;
}

export async function apiRequest<T>(
	context: IExecuteFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	path: string,
	options: Partial<IHttpRequestOptions> = {},
): Promise<T> {
	return (await apiRequestFull<T>(context, method, path, options)).body;
}

/** Follows `next_cursor` until `limit` entries are read, or all of them when there is no limit. */
export async function apiRequestAll<T>(
	context: IExecuteFunctions,
	path: string,
	qs: IDataObject,
	limit?: number,
): Promise<T[]> {
	const entries: T[] = [];
	let cursor: string | null | undefined;
	do {
		const pageSize = Math.min(100, limit === undefined ? 100 : limit - entries.length);
		const page: Page<T> = await apiRequest<Page<T>>(context, 'GET', path, {
			qs: { ...qs, limit: pageSize, ...(cursor ? { cursor } : {}) },
		});
		entries.push(...page.data);
		cursor = page.next_cursor;
	} while (cursor && (limit === undefined || entries.length < limit));
	return entries;
}
