import type { IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError, sleep } from 'n8n-workflow';

import { hasEnded } from './request';
import { apiRequest, apiRequestFull } from './transport';
import type { GenerationRequest, Job } from './types';

/** The longest the API holds a request open while the job is running. */
const LONG_POLL_SECONDS = 50;
const MAX_FAILED_CHECKS = 5;

/** Starts a job, or returns the one this item already started in this execution. A failed one is started again. */
export async function startJob(
	context: IExecuteFunctions,
	request: GenerationRequest,
	key: string,
): Promise<Job> {
	let currentKey = key;
	for (;;) {
		const { statusCode, body: job } = await apiRequestFull<Job>(
			context,
			'POST',
			'/v1/generations',
			{ body: request, headers: { 'Idempotency-Key': currentKey } },
		);
		const existedBefore = statusCode === 200;
		if (!existedBefore || job.status !== 'failed') return job;
		currentKey = `${key}-${job.id}`;
	}
}

/** Waits until the job ends. Throws when it does not succeed, or is still running at `deadline`. */
export async function waitForJob(
	context: IExecuteFunctions,
	started: Job,
	deadline: number,
	itemIndex: number,
): Promise<Job> {
	let job = started;
	let failedChecks = 0;
	while (!hasEnded(job)) {
		if (context.getExecutionCancelSignal()?.aborted) {
			throw new NodeOperationError(context.getNode(), 'The execution was canceled', { itemIndex });
		}
		const remaining = Math.ceil((deadline - Date.now()) / 1000);
		if (remaining <= 0) {
			throw new NodeOperationError(
				context.getNode(),
				`The ${job.object} was not ready within the maximum wait time`,
				{
					itemIndex,
					description: `Job ${job.id} is still running. Get it later with the Job resource, or raise "Max Wait Time (Minutes)".`,
				},
			);
		}
		const askedAt = Date.now();
		try {
			job = await apiRequest<Job>(context, 'GET', `/v1/jobs/${encodeURIComponent(job.id)}`, {
				qs: { wait: Math.min(LONG_POLL_SECONDS, remaining) },
			});
			failedChecks = 0;
		} catch (error) {
			// A lost connection does not end the job, so a few failed checks in a row are fine.
			failedChecks += 1;
			if (failedChecks >= MAX_FAILED_CHECKS) {
				throw new NodeOperationError(context.getNode(), error as Error, {
					itemIndex,
					description: `Job ${job.id} was started. Get it later with the Job resource.`,
				});
			}
		}
		if (!hasEnded(job) && Date.now() - askedAt < 2000) await sleep(2000 * (failedChecks + 1));
	}

	if (job.status !== 'succeeded') {
		throw new NodeOperationError(
			context.getNode(),
			job.error?.message ?? `The ${job.object} job ended as "${job.status}"`,
			{
				itemIndex,
				description: `Job ID: ${job.id}`,
			},
		);
	}
	return job;
}
