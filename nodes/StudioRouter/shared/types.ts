import type { IDataObject } from 'n8n-workflow';

export type MediaType = 'video' | 'image' | 'audio';

export interface JobFile extends IDataObject {
	url: string;
	content_type: string;
	size_bytes?: number;
	role?: string;
	description?: string;
}

export interface Job extends IDataObject {
	id: string;
	object: MediaType;
	status: string;
	model: string;
	mode: string;
	output: JobFile[];
	error: { code: string; message: string; param?: string } | null;
}

export interface ModelOption extends IDataObject {
	name: string;
	values?: string[];
	default?: string | number | boolean;
}

export interface ModelMode extends IDataObject {
	mode: string;
	label: string;
	usd_by_resolution: Record<string, number>;
	inputs?: Array<{ name: string; required?: boolean }>;
	options?: ModelOption[];
	providers: Array<{ provider: string; name: string; price?: { unit?: string } }>;
}

export interface Model extends IDataObject {
	id: string;
	name: string;
	creator: string;
	type: MediaType;
	description: string;
	modes: ModelMode[];
}

/** One entry of the "Input Files" parameter. */
export interface InputFile {
	useAs?: string;
	source: 'binary' | 'url';
	binaryPropertyName?: string;
	url?: string;
}

export interface GenerationRequest extends IDataObject {
	model: string;
	prompt?: string;
	mode?: string;
	inputs?: IDataObject;
	options?: IDataObject;
}
