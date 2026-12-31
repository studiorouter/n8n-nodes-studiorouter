import { createHash } from 'node:crypto';
import type { IDataObject } from 'n8n-workflow';

import type { GenerationRequest, Job, JobFile, Model } from './types';

/** Inputs that take a list of files; the others take one. */
const LIST_INPUTS = ['images', 'reference_images', 'reference_videos', 'reference_audios'];

/** Node option → API option. */
const OPTION_NAMES: Record<string, string> = {
	aspectRatio: 'aspect_ratio',
	audio: 'audio',
	dialogueEnhancement: 'dialogue_enhancement',
	draft: 'draft',
	duration: 'duration',
	fps: 'fps',
	glossary: 'glossary',
	imageSearch: 'image_search',
	negativePrompt: 'negative_prompt',
	outputFormat: 'output_format',
	pitch: 'pitch',
	promptExpansion: 'prompt_expansion',
	quality: 'quality',
	resolution: 'resolution',
	seed: 'seed',
	speed: 'speed',
	targetLanguage: 'target_language',
	transparentBackground: 'transparent_background',
	volume: 'volume',
	webSearch: 'web_search',
};

export interface RequestParameters {
	model: string;
	mode?: string;
	prompt?: string;
	files: Array<{ useAs: string; url: string }>;
	options: IDataObject;
}

export function buildInputs(files: RequestParameters['files']): IDataObject {
	const inputs: Record<string, string | string[]> = {};
	for (const { useAs, url } of files) {
		if (LIST_INPUTS.includes(useAs)) {
			inputs[useAs] = [...((inputs[useAs] as string[] | undefined) ?? []), url];
		} else if (inputs[useAs] !== undefined) {
			throw new Error(`Only one input file can be used as "${useAs.replace(/_/g, ' ')}"`);
		} else {
			inputs[useAs] = url;
		}
	}
	return inputs;
}

export function buildRequest(parameters: RequestParameters): GenerationRequest {
	const { model, mode, prompt, files, options } = parameters;
	const settings: IDataObject = {};
	for (const [name, apiName] of Object.entries(OPTION_NAMES)) {
		const value = options[name];
		if (value !== undefined && value !== null && value !== '') settings[apiName] = value;
	}
	Object.assign(settings, parseSettings(options.otherSettings));

	const metadata: IDataObject = {};
	for (const { key, value } of ((options.metadata as IDataObject)?.entries ?? []) as Array<{
		key: string;
		value: string;
	}>) {
		if (key) metadata[key] = String(value);
	}

	const inputs = buildInputs(files);
	return {
		model,
		...(prompt?.trim() ? { prompt } : {}),
		...(mode ? { mode } : {}),
		...(Object.keys(inputs).length ? { inputs } : {}),
		...(Object.keys(settings).length ? { options: settings } : {}),
		...(options.provider ? { provider: options.provider } : {}),
		...(options.fallback !== undefined ? { fallback: options.fallback } : {}),
		...(options.project ? { project: options.project } : {}),
		...(Object.keys(metadata).length ? { metadata } : {}),
		...(options.webhookUrl ? { webhook_url: options.webhookUrl } : {}),
	};
}

function parseSettings(value: unknown): IDataObject {
	if (value === undefined || value === null || value === '') return {};
	const parsed = typeof value === 'string' ? parseJson(value) : value;
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
		throw new Error('"Other Settings (JSON)" must be a valid JSON object');
	}
	return parsed as IDataObject;
}

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

export function sha256(data: string | Buffer): string {
	return createHash('sha256').update(data).digest('hex');
}

/**
 * The same for every try of one item in one execution, so that "Retry On Fail" picks up the job it already started
 * instead of paying for a second one. A different request gets a different key.
 */
export function idempotencyKey(parts: {
	executionId: string;
	nodeId: string;
	runIndex: number;
	itemIndex: number;
	request: GenerationRequest;
}): string {
	return `n8n-${sha256(JSON.stringify([parts.executionId, parts.nodeId, parts.runIndex, parts.itemIndex, parts.request]))}`;
}

export function hasEnded(job: Job): boolean {
	return !['queued', 'running'].includes(job.status);
}

export function simplifyJob(job: Job): IDataObject {
	return {
		id: job.id,
		status: job.status,
		type: job.object,
		model: job.model,
		mode: job.mode,
		url: job.output[0]?.url ?? null,
		output: job.output,
		cost_usd: job.cost_usd,
		estimated_cost_usd: job.estimated_cost_usd,
		...(job.error ? { error: job.error } : { created_at: job.created_at }),
	};
}

export function simplifyModel(model: Model): IDataObject {
	return {
		id: model.id,
		name: model.name,
		creator: model.creator,
		type: model.type,
		description: model.description,
		modes: model.modes.map((mode) => ({
			mode: mode.mode,
			label: mode.label,
			usd_by_resolution: mode.usd_by_resolution,
			inputs: (mode.inputs ?? []).map((input) => input.name),
			options: (mode.options ?? []).map((option) => option.name),
		})),
	};
}

/** The first file goes in `field`; further ones are named after their content, e.g. `data_subtitles`. */
export function binaryFieldNames(field: string, files: JobFile[]): string[] {
	const used = new Set<string>();
	return files.map((file, index) => {
		const base = index === 0 ? field : `${field}_${file.role ?? index + 1}`;
		let name = base;
		for (let n = 2; used.has(name); n++) name = `${base}_${n}`;
		used.add(name);
		return name;
	});
}

/** For example "from $0.03 per second". */
export function priceLabel(model: Model): string | undefined {
	const prices = Object.values(model.modes[0]?.usd_by_resolution ?? {});
	const unit = model.modes[0]?.providers[0]?.price?.unit;
	if (!prices.length || !unit) return undefined;
	return `from $${Number(Math.min(...prices).toFixed(4))} ${unit}`;
}
