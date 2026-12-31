import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { generationFields, generationOperations } from './descriptions/generation';
import { outputFields, simplifyFields } from './descriptions/output';
import { recordFields, recordOperations } from './descriptions/records';
import { listSearch, loadOptions } from './methods';
import { startJob, waitForJob } from './shared/jobs';
import { downloadOutput, resolveInputFiles } from './shared/media';
import { buildRequest, idempotencyKey, simplifyJob, simplifyModel } from './shared/request';
import { apiRequest, apiRequestAll } from './shared/transport';
import type { GenerationRequest, InputFile, Job, Model } from './shared/types';

/** Jobs started together before waiting for them, so that a long list does not run one by one. */
const BATCH_SIZE = 10;

export class StudioRouter implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Studio Router',
		name: 'studioRouter',
		icon: {
			light: 'file:../../icons/studiorouter.svg',
			dark: 'file:../../icons/studiorouter.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description: 'Generate and edit AI videos, images and audio with one API key',
		defaults: { name: 'Studio Router' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'studioRouterApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Account', value: 'account' },
					{ name: 'Audio', value: 'audio' },
					{ name: 'Image', value: 'image' },
					{ name: 'Job', value: 'job' },
					{ name: 'Model', value: 'model' },
					{ name: 'Video', value: 'video' },
				],
				default: 'video',
			},
			...generationOperations,
			...recordOperations,
			...generationFields,
			...recordFields,
			...outputFields,
			...simplifyFields,
		],
	};

	methods = { listSearch, loadOptions };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;
		const results: INodeExecutionData[][] = items.map(() => []);

		const run = async (itemIndex: number, action: () => Promise<INodeExecutionData[]>) => {
			try {
				results[itemIndex] = await action();
			} catch (error) {
				if (this.continueOnFail()) {
					const { message, description } = error as NodeOperationError;
					results[itemIndex] = [
						{
							json: { error: message, ...(description ? { description } : {}) },
							pairedItem: { item: itemIndex },
						},
					];
					return;
				}
				// An error that already has a type is passed on as it is, with the item added.
				if (error instanceof NodeApiError || error instanceof NodeOperationError) {
					error.context.itemIndex = itemIndex;
				}
				if (error instanceof NodeApiError || (error as JsonObject).response !== undefined) {
					throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		};

		if (operation === 'generate') {
			const uploads = new Map<string, string>();
			for (let start = 0; start < items.length; start += BATCH_SIZE) {
				const batch = items.slice(start, start + BATCH_SIZE).map((_, offset) => start + offset);
				const jobs = new Map<number, { job: Job; deadline: number }>();
				for (const i of batch) {
					await run(i, async () => {
						const { request, key } = await readGeneration(this, i, uploads);
						const job = await startJob(this, request, key);
						const waitMinutes = this.getNodeParameter('waitForCompletion', i)
							? (this.getNodeParameter('maxWaitMinutes', i) as number)
							: 0;
						if (!waitMinutes) return [toItem(this, i, job)];
						jobs.set(i, { job, deadline: Date.now() + waitMinutes * 60_000 });
						return [];
					});
				}
				for (const [i, { job, deadline }] of jobs) {
					await run(i, async () => [
						await toItemWithFiles(this, i, await waitForJob(this, job, deadline, i)),
					]);
				}
			}
			return [results.flat()];
		}

		const uploads = new Map<string, string>();
		for (let i = 0; i < items.length; i++) {
			await run(i, async () => {
				if (operation === 'estimate') {
					const { request } = await readGeneration(this, i, uploads);
					return toItems(
						i,
						await apiRequest<IDataObject>(this, 'POST', '/v1/estimate', { body: request }),
					);
				}
				if (resource === 'job') return await runJobOperation(this, i, operation);
				if (resource === 'model') return await runModelOperation(this, i, operation);
				return toItems(i, await apiRequest<IDataObject>(this, 'GET', '/v1/balance'));
			});
		}
		return [results.flat()];
	}
}

function toItems(itemIndex: number, data: IDataObject | IDataObject[]): INodeExecutionData[] {
	return [data].flat().map((json) => ({ json, pairedItem: { item: itemIndex } }));
}

function toItem(context: IExecuteFunctions, itemIndex: number, job: Job): INodeExecutionData {
	const simplify = context.getNodeParameter('simplify', itemIndex) as boolean;
	return { json: simplify ? simplifyJob(job) : job, pairedItem: { item: itemIndex } };
}

async function toItemWithFiles(
	context: IExecuteFunctions,
	itemIndex: number,
	job: Job,
): Promise<INodeExecutionData> {
	const item = toItem(context, itemIndex, job);
	// An AI Agent reads the links; it cannot use binary data.
	const download =
		job.output.length > 0 &&
		!context.isToolExecution() &&
		(context.getNodeParameter('downloadFiles', itemIndex) as boolean);
	if (!download) return item;
	const field = context.getNodeParameter('outputBinaryPropertyName', itemIndex) as string;
	return { ...item, binary: await downloadOutput(context, job, field) };
}

async function readGeneration(
	context: IExecuteFunctions,
	itemIndex: number,
	uploads: Map<string, string>,
): Promise<{ request: GenerationRequest; key: string }> {
	const resource = context.getNodeParameter('resource', itemIndex) as string;
	const parameters = {
		model: context.getNodeParameter('model', itemIndex, '', { extractValue: true }) as string,
		mode:
			resource === 'image'
				? undefined
				: (context.getNodeParameter('mode', itemIndex, '') as string),
		prompt: context.getNodeParameter('prompt', itemIndex, '') as string,
		options: context.getNodeParameter('options', itemIndex, {}) as IDataObject,
	};
	const files = await resolveInputFiles(
		context,
		itemIndex,
		context.getNodeParameter('inputFiles.files', itemIndex, []) as InputFile[],
		uploads,
	);
	return {
		request: buildRequest({ ...parameters, files }),
		key: idempotencyKey({
			executionId: context.getExecutionId(),
			nodeId: context.getNode().id,
			runIndex: context.getWorkflowDataProxy(itemIndex).$runIndex,
			itemIndex,
			request: buildRequest({
				...parameters,
				files: files.map(({ useAs, fingerprint }) => ({ useAs, url: fingerprint })),
			}),
		}),
	};
}

async function runJobOperation(
	context: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	if (operation === 'getAll') {
		const { status, ...filters } = context.getNodeParameter(
			'filters',
			itemIndex,
			{},
		) as IDataObject;
		const limit = context.getNodeParameter('returnAll', itemIndex)
			? undefined
			: (context.getNodeParameter('limit', itemIndex) as number);
		const jobs = await apiRequestAll<Job>(
			context,
			'/v1/jobs',
			{ ...filters, ...((status as string[])?.length ? { status: String(status) } : {}) },
			limit,
		);
		return jobs.map((job) => toItem(context, itemIndex, job));
	}

	const id = (context.getNodeParameter('jobId', itemIndex) as string).trim();
	const path = `/v1/jobs/${encodeURIComponent(id)}`;
	if (operation === 'cancel') {
		return [toItem(context, itemIndex, await apiRequest<Job>(context, 'POST', `${path}/cancel`))];
	}
	return [await toItemWithFiles(context, itemIndex, await apiRequest<Job>(context, 'GET', path))];
}

async function runModelOperation(
	context: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	const simplify = context.getNodeParameter('simplify', itemIndex) as boolean;
	let models: Model[];
	if (operation === 'get') {
		const id = context.getNodeParameter('model', itemIndex, '', { extractValue: true }) as string;
		models = [await apiRequest<Model>(context, 'GET', `/v1/models/${encodeURIComponent(id)}`)];
	} else {
		const { type } = context.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		const { data } = await apiRequest<{ data: Model[] }>(context, 'GET', '/v1/models', {
			qs: type ? { type } : {},
		});
		models = context.getNodeParameter('returnAll', itemIndex)
			? data
			: data.slice(0, context.getNodeParameter('limit', itemIndex) as number);
	}
	return toItems(itemIndex, simplify ? models.map(simplifyModel) : models);
}
