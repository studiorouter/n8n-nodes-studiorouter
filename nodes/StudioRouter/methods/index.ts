import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodePropertyOptions,
	INodeParameterResourceLocator,
} from 'n8n-workflow';

import { priceLabel } from '../shared/request';
import { apiRequest } from '../shared/transport';
import type { Model, ModelMode } from '../shared/types';

function selectedModel(context: ILoadOptionsFunctions): string {
	const model = context.getCurrentNodeParameter('model') as
		| INodeParameterResourceLocator
		| string
		| undefined;
	return String((typeof model === 'object' ? model?.value : model) ?? '');
}

async function modesOfSelectedModel(context: ILoadOptionsFunctions): Promise<ModelMode[]> {
	const id = selectedModel(context);
	if (!id) return [];
	const model = await apiRequest<Model>(context, 'GET', `/v1/models/${encodeURIComponent(id)}`);
	return model.modes;
}

/** The values the model takes for an option, in the chosen mode or in any of its modes. */
async function optionValues(
	context: ILoadOptionsFunctions,
	option: string,
): Promise<INodePropertyOptions[]> {
	const modes = await modesOfSelectedModel(context);
	const chosen = context.getCurrentNodeParameter('mode') as string | undefined;
	const values = new Set<string>();
	for (const mode of modes) {
		if (chosen && mode.mode !== chosen) continue;
		for (const value of mode.options?.find(({ name }) => name === option)?.values ?? []) {
			values.add(value);
		}
	}
	return [...values].map((value) => ({ name: value, value }));
}

export const listSearch = {
	async getModels(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
		const type = this.getCurrentNodeParameter('resource') as string;
		const { data } = await apiRequest<{ data: Model[] }>(this, 'GET', '/v1/models', {
			qs: ['video', 'image', 'audio'].includes(type) ? { type } : {},
		});
		const search = filter?.toLowerCase() ?? '';
		return {
			results: data
				.filter(({ id, name, creator }) =>
					`${id} ${name} ${creator}`.toLowerCase().includes(search),
				)
				.map((model) => {
					const price = priceLabel(model);
					return {
						name: price ? `${model.name} (${price})` : model.name,
						value: model.id,
					};
				}),
		};
	},
};

export const loadOptions = {
	async getModes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const modes = await modesOfSelectedModel(this);
		return [
			{ name: 'Automatic (From the Input Files)', value: '' },
			...modes.map(({ mode, label }) => ({ name: label, value: mode })),
		];
	},

	async getResolutions(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return await optionValues(this, 'resolution');
	},

	async getAspectRatios(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return await optionValues(this, 'aspect_ratio');
	},

	async getTargetLanguages(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return await optionValues(this, 'target_language');
	},

	async getProviders(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const providers = new Map<string, string>();
		for (const mode of await modesOfSelectedModel(this)) {
			for (const { provider, name } of mode.providers) providers.set(provider, name);
		}
		return [...providers].map(([value, name]) => ({ name, value }));
	},

	async getProjects(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const { data } = await apiRequest<{ data: IDataObject[] }>(this, 'GET', '/v1/projects');
		return data.map(({ id, name }) => ({ name: String(name), value: String(id) }));
	},
};
