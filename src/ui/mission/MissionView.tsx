import type { Station } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { missionStore, useMissions } from '@state/missionStore';
import { PythonMission } from './PythonMission';
import { ShellMission } from './ShellMission';

/**
 * Chamado aberto numa estação. A `key` com a tentativa recria tudo do zero
 * ao clicar em "Recomeçar".
 */
export function MissionView({
  station,
  content,
  active,
}: {
  station: Station;
  content: GameContent;
  active: boolean;
}) {
  const missionId = useMissions((s) => s.open[station]);
  const attempt = useMissions((s) => (missionId ? (s.attempts[missionId] ?? 0) : 0));
  const mission = missionId ? content.missionsById.get(missionId) : undefined;
  if (!mission) return null;

  const props = {
    mission,
    content,
    active,
    onClose: () => {
      missionStore.getState().closeMission(station);
    },
    onRestart: () => {
      missionStore.getState().restartMission(mission.id);
    },
  };
  const key = `${mission.id}:${String(attempt)}`;
  return mission.initialState.kind === 'python' ? (
    <PythonMission key={key} {...props} />
  ) : (
    <ShellMission key={key} {...props} />
  );
}
