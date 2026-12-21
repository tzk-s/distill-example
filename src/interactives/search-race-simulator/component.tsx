'use client';

import { InteractiveFrame } from '../frame';
import {
  NOTES,
  RaceButtons,
  RaceCode,
  RaceScreen,
  RaceSummary,
  RaceTimeline,
  useSearchRace,
} from './parts';
import type { SearchRaceSimulatorProps } from './schema';

export default function SearchRaceSimulator({
  title,
  description,
  props,
}: {
  title: string;
  description: string | undefined;
  props: SearchRaceSimulatorProps;
}) {
  const race = useSearchRace(props.firstQuery, props.secondQuery);
  return (
    <InteractiveFrame title={title} description={description} notes={NOTES}>
      <p className="text-sm leading-relaxed">
        「{props.firstQuery}」→「{props.secondQuery}」の順に検索します。先に送った「
        {props.firstQuery}」の応答の方が遅れて届きます。
      </p>
      <div className="mt-3">
        <RaceButtons mode={race.mode} onRun={race.run} onReset={race.reset} />
      </div>
      <div className="mt-2">
        <RaceScreen result={race.result} />
      </div>
      <RaceSummary result={race.result} />
      <RaceTimeline result={race.result} />
      <div className="mt-4">
        <RaceCode mode={race.mode ?? 'bug'} />
      </div>
    </InteractiveFrame>
  );
}
