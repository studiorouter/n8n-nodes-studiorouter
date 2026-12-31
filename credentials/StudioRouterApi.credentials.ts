import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class StudioRouterApi implements ICredentialType {
	name = 'studioRouterApi';

	displayName = 'Studio Router API';

	icon: Icon = {
		light: 'file:../icons/studiorouter.svg',
		dark: 'file:../icons/studiorouter.dark.svg',
	};

	documentationUrl =
		'https://github.com/studiorouter/n8n-nodes-studiorouter?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'sr_live_...',
			description:
				'Create a key in your <a href="https://studiorouter.com/dashboard" target="_blank">Studio Router dashboard</a>',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.studiorouter.com',
			url: '/v1/balance',
			method: 'GET',
		},
	};
}
