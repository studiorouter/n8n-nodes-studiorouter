import type { IBinaryKeyData, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { binaryFieldNames, sha256 } from './request';
import { apiRequest } from './transport';
import type { InputFile, Job } from './types';

export interface ResolvedFile {
	useAs: string;
	url: string;
	/** Identifies the content, also when the same file is uploaded again under another URL. */
	fingerprint: string;
}

/** Turns input files into URLs. A file from a binary field is uploaded once per run, however many items use it. */
export async function resolveInputFiles(
	context: IExecuteFunctions,
	itemIndex: number,
	files: InputFile[],
	uploads: Map<string, string>,
): Promise<ResolvedFile[]> {
	const resolved: ResolvedFile[] = [];
	for (const file of files) {
		const useAs = file.useAs ?? 'images';
		if (file.source === 'url') {
			const url = file.url?.trim();
			if (!url) {
				throw new NodeOperationError(context.getNode(), 'An input file has no URL', { itemIndex });
			}
			resolved.push({ useAs, url, fingerprint: url });
			continue;
		}

		const field = file.binaryPropertyName?.trim() || 'data';
		const binary = context.helpers.assertBinaryData(itemIndex, field);
		const buffer = await context.helpers.getBinaryDataBuffer(itemIndex, field);
		const fingerprint = sha256(buffer);
		let url = uploads.get(fingerprint);
		if (!url) {
			const uploaded = await apiRequest<{ url: string }>(context, 'POST', '/v1/files', {
				body: buffer,
				headers: { 'Content-Type': binary.mimeType },
			});
			url = uploaded.url;
			uploads.set(fingerprint, url);
		}
		resolved.push({ useAs, url, fingerprint });
	}
	return resolved;
}

/** Downloads a job's files into binary fields. The links are public, so no credential is sent. */
export async function downloadOutput(
	context: IExecuteFunctions,
	job: Job,
	field: string,
): Promise<IBinaryKeyData> {
	const names = binaryFieldNames(field, job.output);
	const binary: IBinaryKeyData = {};
	for (const [index, file] of job.output.entries()) {
		const content = await context.helpers.httpRequest({
			method: 'GET',
			url: file.url,
			encoding: 'stream',
		});
		binary[names[index]] = await context.helpers.prepareBinaryData(
			content,
			file.url.split('?')[0].split('/').pop(),
			file.content_type,
		);
	}
	return binary;
}
