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
  comparable?: (values: V) => V;
};

export const needsPatch = <V extends WithStatus>(
  current: V,
  server: V,
  forcePatch: boolean,
  comparable: (values: V) => V = (values) => values,
) =>
  forcePatch ||
  !isEqual(
    comparable({ ...server, status: current.status }),
    comparable(current),
  );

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
  comparable,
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
  const patchNeeded = needsPatch(current, server, forcePatch, comparable);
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
