import type { INodeProperties } from 'n8n-workflow';

/** Shown wherever a finished job can be returned: after generating, and when getting a job. */
const RETURNS_FILES = [
	{ resource: ['video', 'image', 'audio'], operation: ['generate'], waitForCompletion: [true] },
	{ resource: ['job'], operation: ['get'] },
];

export const outputFields: INodeProperties[] = RETURNS_FILES.flatMap((show): INodeProperties[] => [
	{
		displayName: 'Download Files',
		name: 'downloadFiles',
		type: 'boolean',
		default: true,
		displayOptions: { show },
		description:
			'Whether to return the files as binary data, ready for nodes that upload or send them. The links are returned either way and do not expire.',
	},
	{
		displayName: 'Put Output File in Field',
		name: 'outputBinaryPropertyName',
		type: 'string',
		default: 'data',
		required: true,
		displayOptions: { show: { ...show, downloadFiles: [true] } },
		hint: 'The name of the output binary field to put the file in',
	},
]);

const RETURNS_LONG_OBJECTS = [
	{ resource: ['video', 'image', 'audio'], operation: ['generate'] },
	{ resource: ['job'], operation: ['get', 'getAll', 'cancel'] },
	{ resource: ['model'], operation: ['get', 'getAll'] },
];

export const simplifyFields: INodeProperties[] = RETURNS_LONG_OBJECTS.map((show) => ({
	displayName: 'Simplify',
	name: 'simplify',
	type: 'boolean',
	default: true,
	displayOptions: { show },
	description: 'Whether to return a simplified version of the response instead of the raw data',
}));
