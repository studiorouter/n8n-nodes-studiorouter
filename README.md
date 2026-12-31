# @studiorouter/n8n-nodes-studiorouter

This is an n8n community node. It lets you make and edit AI videos, images and audio in your n8n workflows with [Studio Router](https://studiorouter.com).

Studio Router gives you Seedance, Muse, Wan, GPT Image, Nano Banana and more with one API key. Each job runs on the cheapest provider that supports your model and settings, at provider cost, paid from prepaid credit. There is no subscription, and failed generations are free.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Usage](#usage) · [Examples](#examples) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation and install `@studiorouter/n8n-nodes-studiorouter`.

## Credentials

1. [Sign in to Studio Router](https://studiorouter.com/dashboard?utm_source=n8n&utm_medium=integration) and copy your API key, or create a separate one for n8n.
2. In n8n, create a **Studio Router API** credential and paste the key. n8n checks it by reading your balance, which is free.

## Operations

| Resource            | Operation             | What it does                                                                                                                       |
| ------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Video               | Generate              | Makes a video from a prompt, a first or last frame, or references. Also edits, extends and upscales videos, and makes photos talk. |
| Image               | Generate              | Makes an image from a prompt, or edits and combines images.                                                                        |
| Audio               | Generate              | Makes speech, music and sound effects, dubs a video, or splits a recording into tracks.                                            |
| Video, Image, Audio | Estimate Cost         | Returns the price of the same request. Nothing is made or charged.                                                                 |
| Job                 | Get, Get Many, Cancel | Returns the status and files of your jobs, or cancels one that has not started.                                                    |
| Model               | Get, Get Many         | Returns the models with their modes, settings and prices.                                                                          |
| Account             | Get Balance           | Returns the credit you have left.                                                                                                  |

## Usage

**Models.** The list is always up to date and shows the lowest price of each model. Resolutions, aspect ratios and languages follow the model you choose.

**Input files.** Add one entry per file, from a binary field of an earlier node or from a public URL, and choose what it is for, such as First Frame, Reference Image or Voice Sample. The **Mode** follows from the files. Choose it yourself to extend a video or to split a recording.

**Results.** The node waits until the file is ready and returns it as binary data, with its link and what it cost. Links do not expire. A result with several files, such as a dubbed video with subtitles, uses one binary field per file: `data`, `data_audio`, `data_subtitles`.

**Long videos.** Raise **Max Wait Time**, or turn off **Wait for Completion**, add a Wait node, and get the file with **Job > Get**.

**Retries.** You can turn on n8n's **Retry On Fail**. A retry continues with the job that was already started instead of paying for a second one. If that job failed, which is free, it starts a new one.

**AI Agents.** Add the node as a tool of an AI Agent. The agent gets the link of each result.

## Examples

Copy a file and paste it into an n8n workflow:

- [Make an image and animate it](https://github.com/studiorouter/n8n-nodes-studiorouter/blob/main/examples/image-to-video.json)
- [Product photo to video ad](https://github.com/studiorouter/n8n-nodes-studiorouter/blob/main/examples/product-photo-to-video.json), from a form with a photo and a description

## Compatibility

Tested with n8n 2.50.20.

## Resources

- [Studio Router documentation](https://studiorouter.com/docs)
- [Models and prices](https://studiorouter.com/models)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- Questions: [support@studiorouter.com](mailto:support@studiorouter.com)

## License

[MIT](https://github.com/studiorouter/n8n-nodes-studiorouter/blob/main/LICENSE)
