import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { hvigor } from '@ohos/hvigor';
import { appTasks, OhosAppContext, OhosPluginId } from '@ohos/hvigor-ohos-plugin';

hvigor.nodesEvaluated(() => {
  const project = hvigor.getRootNode();
  const context = project.getContext(OhosPluginId.OHOS_APP_PLUGIN) as OhosAppContext;
  if (context.getBuildMode() !== 'release') return;
  const workspace = resolve(project.getNodePath(), '../..');
  const entry = hvigor.getNodeByName('entry');
  if (!entry) throw Error('Harmony release is missing its entry module');
  const verify = (packages: string[] = []) => {
    const args = ['scripts/sync-web-assets.py', '--verify-native', 'harmony'];
    for (const file of packages) args.push('--package', file);
    execFileSync('python', args, { cwd: workspace, stdio: 'inherit', windowsHide: true });
  };
  entry.registerTask({
    name: 'verifyReleaseWebAssets',
    postDependencies: ['default@PreBuild'],
    run: () => verify(),
  });
  entry.registerTask({
    name: 'verifyReleasePackagedWebAssets',
    dependencies: ['default@SignHap'],
    postDependencies: ['assembleHap'],
    run() {
      const output = resolve(entry.getNodePath(), 'build/default/outputs/default');
      const packages = readdirSync(output).filter(name => name.endsWith('.hap')).map(name => resolve(output, name));
      if (!packages.length) throw Error('Release did not produce a HAP');
      verify(packages);
    },
  });
});

export default { system: appTasks, plugins: [] };
