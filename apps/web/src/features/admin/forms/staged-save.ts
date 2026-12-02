import { isEqual } from './is-equal';

type WithStatus = { status: string };

export type StagedProgress<V> = { revision: string; server: V };

type StagedSave<V extends WithStatus, R extends { revision: string }> = {
  current: V;
  server: V;
  revision: string;
  forcePatch: boolean;
  patch: (revision: string, server: V) => Promise<R>;
  changeStatus: (revision: string) => Promise<R>;
  onStep: (progress: StagedProgress<V>) => void;
};

export const needsPatch = <V extends WithStatus>(
  current: V,
  server: V,
  forcePatch: boolean,
) => forcePatch || !isEqual({ ...server, status: current.status }, current);

export async function saveInStages<
  V extends WithStatus,
  R extends { revision: string },
>({
  current,
  server,
  revision,
  forcePatch,
  patch,
  changeStatus,
  onStep,
}: StagedSave<V, R>) {
  const run = { revision, server, saved: null as R | null };
  const patchStep = async () => {
    const saved = await patch(run.revision, run.server);
    run.saved = saved;
    run.revision = saved.revision;
    run.server = { ...current, status: run.server.status };
    onStep({ revision: run.revision, server: run.server });
  };
  const statusStep = async () => {
    const saved = await changeStatus(run.revision);
    run.saved = saved;
    run.revision = saved.revision;
    run.server = { ...run.server, status: current.status };
    onStep({ revision: run.revision, server: run.server });
  };
  const patchNeeded = needsPatch(current, server, forcePatch);
  const statusNeeded = server.status !== current.status;
  if (server.status === 'PUBLISHED' && statusNeeded) {
    await statusStep();
    if (patchNeeded) await patchStep();
  } else {
    if (patchNeeded) await patchStep();
    if (statusNeeded) await statusStep();
  }
  return { revision: run.revision, saved: run.saved };
}
