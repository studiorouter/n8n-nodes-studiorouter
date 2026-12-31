import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

import type { MediaType } from '../shared/types';

const GENERATION_RESOURCES: MediaType[] = ['video', 'image', 'audio'];

function operations(
	resource: MediaType,
	nouns: { one: string; generate: string },
): INodeProperties {
	return {
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [resource] } },
		options: [
			{
				name: 'Estimate Cost',
				value: 'estimate',
				description: `Get the price of ${nouns.one} before making it, free of charge`,
				action: `Estimate cost of ${nouns.one}`,
			},
			{
				name: 'Generate',
				value: 'generate',
				description: nouns.generate,
				action: `Generate ${nouns.one}`,
			},
		],
		default: 'generate',
	};
}

export const generationOperations: INodeProperties[] = [
	operations('video', {
		one: 'a video',
		generate: 'Make, edit, extend or upscale a video from a prompt, images, video or audio',
	}),
	operations('image', {
		one: 'an image',
		generate: 'Make an image from a prompt, or edit and combine images',
	}),
	operations('audio', {
		one: 'audio',
		generate: 'Make speech, music or sound effects, dub a video, or split a recording into tracks',
	}),
];

const USE_AS_OPTIONS: Record<'video' | 'audio', INodePropertyOptions[]> = {
	video: [
		{ name: 'First Frame or Photo', value: 'image', description: 'Image the video starts from' },
		{ name: 'Last Frame', value: 'last_image', description: 'Image the video ends on' },
		{
			name: 'Reference Audio',
			value: 'reference_audios',
			description: 'Voice or sound to follow. Can be added more than once.',
		},
		{
			name: 'Reference Image',
			value: 'reference_images',
			description: 'Character, product or style to keep. Can be added more than once.',
		},
		{
			name: 'Reference Video',
			value: 'reference_videos',
			description: 'Motion or look to follow. Can be added more than once.',
		},
		{ name: 'Speech Recording', value: 'audio', description: 'What a talking avatar says' },
		{ name: 'Video', value: 'video', description: 'Video to edit, extend or upscale' },
	],
	audio: [
		{ name: 'Recording', value: 'audio', description: 'Recording to split into tracks' },
		{ name: 'Video', value: 'video', description: 'Video to dub or to add sound to' },
		{
			name: 'Voice Sample',
			value: 'reference_audios',
			description: 'Voice to speak with. Can be added more than once.',
		},
	],
};

const USE_AS: Record<MediaType, INodeProperties[]> = {
	video: [
		{
			displayName: 'Use As',
			name: 'useAs',
			type: 'options',
			options: USE_AS_OPTIONS.video,
			default: 'image',
		},
	],
	image: [],
	audio: [
		{
			displayName: 'Use As',
			name: 'useAs',
			type: 'options',
			options: USE_AS_OPTIONS.audio,
			default: 'video',
		},
	],
};

function inputFiles(resource: MediaType, description: string): INodeProperties {
	const source: INodeProperties[] = [
		{
			displayName: 'Source',
			name: 'source',
			type: 'options',
			options: [
				{ name: 'Binary Field', value: 'binary', description: 'A file from an earlier node' },
				{ name: 'URL', value: 'url', description: 'A public link' },
			],
			default: 'binary',
		},
		{
			displayName: 'Input Binary Field',
			name: 'binaryPropertyName',
			type: 'string',
			default: 'data',
			displayOptions: { show: { source: ['binary'] } },
			description: 'Name of the field that holds the file',
		},
		{
			displayName: 'URL',
			name: 'url',
			type: 'string',
			default: '',
			placeholder: 'https://example.com/photo.jpg',
			displayOptions: { show: { source: ['url'] } },
			description: 'Public link to the file',
		},
	];
	return {
		displayName: 'Input Files',
		name: 'inputFiles',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Input File',
		default: {},
		displayOptions: { show: { resource: [resource], operation: ['generate', 'estimate'] } },
		description,
		options: [
			{
				displayName: 'File',
				name: 'files',
				values: [...USE_AS[resource], ...source],
			},
		],
	};
}

/** Options every type has, next to its own. */
const SHARED_OPTIONS: INodeProperties[] = [
	{
		displayName: 'Metadata',
		name: 'metadata',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Label',
		default: {},
		description: 'Your own labels, returned with the job',
		options: [
			{
				displayName: 'Label',
				name: 'entries',
				values: [
					{ displayName: 'Key', name: 'key', type: 'string', default: '' },
					{ displayName: 'Value', name: 'value', type: 'string', default: '' },
				],
			},
		],
	},
	{
		displayName: 'Other Settings (JSON)',
		name: 'otherSettings',
		type: 'json',
		default: '{}',
		description:
			'Settings of the model that are not listed here, by the names that the Model resource returns',
	},
	{
		displayName: 'Project Name or ID',
		name: 'project',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getProjects' },
		default: '',
		description:
			'Project to save the result to. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Provider Name or ID',
		name: 'provider',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getProviders', loadOptionsDependsOn: ['model.value'] },
		default: '',
		description:
			'Provider to run on instead of the cheapest one. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Try Other Providers',
		name: 'fallback',
		type: 'boolean',
		default: true,
		description:
			'Whether to try the next cheapest provider if the first one fails. You pay the price of the provider that delivers.',
	},
	{
		displayName: 'Webhook URL',
		name: 'webhookUrl',
		type: 'string',
		default: '',
		placeholder: 'https://example.com/webhook',
		description: 'Public https:// link that is called once when the job ends',
	},
];

const RESOLUTION: INodeProperties = {
	displayName: 'Resolution Name or ID',
	name: 'resolution',
	type: 'options',
	typeOptions: {
		loadOptionsMethod: 'getResolutions',
		loadOptionsDependsOn: ['model.value', 'mode'],
	},
	default: '',
	description:
		'Resolution of the result. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

const ASPECT_RATIO: INodeProperties = {
	displayName: 'Aspect Ratio Name or ID',
	name: 'aspectRatio',
	type: 'options',
	typeOptions: {
		loadOptionsMethod: 'getAspectRatios',
		loadOptionsDependsOn: ['model.value', 'mode'],
	},
	default: '',
	description:
		'Shape of the result. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

const SEED: INodeProperties = {
	displayName: 'Seed',
	name: 'seed',
	type: 'number',
	typeOptions: { minValue: 0 },
	default: 0,
	description: 'Number that makes similar results more likely when it is used again',
};

const DURATION: INodeProperties = {
	displayName: 'Duration (Seconds)',
	name: 'duration',
	type: 'number',
	typeOptions: { minValue: 1 },
	default: 5,
	description: 'Length of the result. Each model has its own range.',
};

const MODEL_OPTIONS: Record<MediaType, INodeProperties[]> = {
	video: [
		ASPECT_RATIO,
		{
			displayName: 'Audio',
			name: 'audio',
			type: 'boolean',
			default: true,
			description: 'Whether to make sound with the video',
		},
		{
			displayName: 'Draft',
			name: 'draft',
			type: 'boolean',
			default: true,
			description: 'Whether to make a cheaper draft first, on models that offer it',
		},
		DURATION,
		{
			displayName: 'Frame Rate',
			name: 'fps',
			type: 'number',
			default: 30,
			description: 'Frames per second, for video upscalers',
		},
		{
			displayName: 'Negative Prompt',
			name: 'negativePrompt',
			type: 'string',
			default: '',
			placeholder: 'e.g. text overlays, watermark',
			description: 'What should not appear in the video',
		},
		{
			displayName: 'Prompt Expansion',
			name: 'promptExpansion',
			type: 'options',
			options: [
				{ name: 'Off', value: 'off', description: 'Use the prompt word for word' },
				{ name: 'On', value: 'on', description: 'Let the model add detail to the prompt' },
				{ name: 'Quality', value: 'quality', description: 'A slower, richer rewrite' },
			],
			default: 'off',
			description: 'Whether the model may rewrite the prompt first',
		},
		RESOLUTION,
		SEED,
	],
	image: [
		ASPECT_RATIO,
		{
			displayName: 'Image Search',
			name: 'imageSearch',
			type: 'boolean',
			default: true,
			description: 'Whether the model may look up images on the web',
		},
		{
			displayName: 'Output Format',
			name: 'outputFormat',
			type: 'options',
			options: [
				{ name: 'JPEG', value: 'jpeg' },
				{ name: 'PNG', value: 'png' },
				{ name: 'WebP', value: 'webp' },
			],
			default: 'png',
			description: 'File format of the image',
		},
		{
			displayName: 'Quality',
			name: 'quality',
			type: 'options',
			options: [
				{ name: 'High', value: 'high' },
				{ name: 'Low', value: 'low' },
				{ name: 'Medium', value: 'medium' },
			],
			default: 'medium',
			description: 'Level of detail, which also changes the price',
		},
		RESOLUTION,
		SEED,
		{
			displayName: 'Transparent Background',
			name: 'transparentBackground',
			type: 'boolean',
			default: true,
			description: 'Whether to leave the background transparent',
		},
		{
			displayName: 'Web Search',
			name: 'webSearch',
			type: 'boolean',
			default: true,
			description: 'Whether the model may look up facts on the web',
		},
	],
	audio: [
		{
			displayName: 'Dialogue Enhancement',
			name: 'dialogueEnhancement',
			type: 'options',
			options: [
				{ name: 'High', value: 'high' },
				{ name: 'Low', value: 'low' },
				{ name: 'Medium', value: 'medium' },
				{ name: 'Off', value: 'off' },
			],
			default: 'medium',
			description: 'How much to bring speech forward',
		},
		DURATION,
		{
			displayName: 'Glossary',
			name: 'glossary',
			type: 'string',
			typeOptions: { rows: 2 },
			default: '',
			description: 'Names and terms to keep or translate in a set way when dubbing',
		},
		{
			displayName: 'Output Format',
			name: 'outputFormat',
			type: 'options',
			options: [
				{ name: 'MP3', value: 'mp3' },
				{ name: 'WAV', value: 'wav' },
			],
			default: 'mp3',
			description: 'File format of the audio',
		},
		{
			displayName: 'Pitch',
			name: 'pitch',
			type: 'number',
			default: 0,
			description: 'Shift in semitones',
		},
		{
			displayName: 'Speed',
			name: 'speed',
			type: 'number',
			typeOptions: { numberPrecision: 2 },
			default: 1,
			description: 'Speaking rate, where 1 is normal',
		},
		{
			displayName: 'Target Language Name or ID',
			name: 'targetLanguage',
			type: 'options',
			typeOptions: {
				loadOptionsMethod: 'getTargetLanguages',
				loadOptionsDependsOn: ['model.value', 'mode'],
			},
			default: '',
			description:
				'Language to dub the video into. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		},
		{
			displayName: 'Volume',
			name: 'volume',
			type: 'number',
			typeOptions: { numberPrecision: 2 },
			default: 1,
			description: 'Loudness, where 1 is normal',
		},
	],
};

function options(resource: MediaType): INodeProperties {
	return {
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: [resource], operation: ['generate', 'estimate'] } },
		description: 'Without options, the defaults of the model apply',
		options: [...MODEL_OPTIONS[resource], ...SHARED_OPTIONS].sort((a, b) =>
			a.displayName.localeCompare(b.displayName),
		),
	};
}

export const generationFields: INodeProperties[] = [
	{
		displayName: 'Model',
		name: 'model',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: {
			show: { resource: GENERATION_RESOURCES, operation: ['generate', 'estimate'] },
		},
		description: 'The model to use. The list shows the lowest price of each one.',
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'getModels', searchable: true },
			},
			{
				displayName: 'ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. seedance-2.5',
			},
		],
	},
	{
		displayName: 'Mode Name or ID',
		name: 'mode',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getModes', loadOptionsDependsOn: ['model.value'] },
		default: '',
		displayOptions: {
			show: { resource: ['video', 'audio'], operation: ['generate', 'estimate'] },
		},
		description:
			'What the model does with the input files. Choose Extend to continue a video, or Separate to split a recording. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Prompt',
		name: 'prompt',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		placeholder: 'e.g. A red kite over a quiet beach at sunset, slow aerial shot',
		displayOptions: {
			show: { resource: GENERATION_RESOURCES, operation: ['generate', 'estimate'] },
		},
		description:
			'What to make, or how to change the input files. Leave it empty to upscale or dub a video.',
	},
	inputFiles('video', 'Images, videos or audio to start from'),
	inputFiles('image', 'Images to edit or combine. The prompt can refer to them in this order.'),
	inputFiles('audio', 'A video, a recording or voice samples to work from'),
	{
		displayName: 'Wait for Completion',
		name: 'waitForCompletion',
		type: 'boolean',
		default: true,
		displayOptions: { show: { resource: GENERATION_RESOURCES, operation: ['generate'] } },
		description:
			'Whether to wait for the result. When off, the node returns the job at once and you can get the result later with the Job resource.',
	},
	{
		displayName: 'Max Wait Time (Minutes)',
		name: 'maxWaitMinutes',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 20,
		displayOptions: {
			show: {
				resource: GENERATION_RESOURCES,
				operation: ['generate'],
				waitForCompletion: [true],
			},
		},
		description:
			'How long to wait before the node stops with an error. The job itself keeps running.',
	},
	options('video'),
	options('image'),
	options('audio'),
];
