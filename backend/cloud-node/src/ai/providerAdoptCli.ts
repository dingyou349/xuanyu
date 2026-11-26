import { createInternalProviderAdopt } from './internalModelChannel.js';

// Explicit operator-only handover. The AI process retains the old credential and
// performs all consistency checks; neither credential is passed on the command line.
const version=process.argv[2],ack=process.argv[3];
if(!version || !/^(0|[1-9]\d{0,15})$/.test(version) || !Number.isSafeInteger(Number(version)) || ack!=='--all-ai-instances-upgraded' || process.argv.length!==4)
  throw new Error('Usage: providerAdoptCli <expected-policy-version> --all-ai-instances-upgraded');
const origin=process.env.HOROSA_AI_INTERNAL_ORIGIN,secret=process.env.HOROSA_AI_INTERNAL_SECRET;
if(!origin || !secret) throw new Error('Trusted AI service channel is unavailable');
const result=await createInternalProviderAdopt({origin,secret})(Number(version));
process.stdout.write(`Provider registry ${result.alreadyEnabled?'already enabled':'enabled'}; connection ${result.connectionId}\n`);
