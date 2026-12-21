'use client';

import { Component, type ComponentType, lazy, type ReactNode, Suspense } from 'react';
import { REACT_EFFECT_SIMULATOR_ID } from './react-effect-simulator/schema';
import { SEARCH_RACE_SIMULATOR_ID } from './search-race-simulator/schema';
import { USE_STATE_COUNTER_ID } from './use-state-counter/schema';

// 教材の表示（Client Component）。部品は必要なときだけ読み込む（React.lazy）。
// props は、サーバー側で checkInteractive を通った値だけが渡される（note-blocks.tsx）。
// 描画中の例外は、この教材の中だけで受け止め、ノートの他の部分は表示を続ける（docs/content-schema.md §3.4）。

type HostProps = { title: string; description: string | undefined; props: unknown };

const COMPONENTS: Record<string, ComponentType<HostProps>> = {
  [USE_STATE_COUNTER_ID]: lazy(
    () => import('./use-state-counter/component'),
  ) as ComponentType<HostProps>,
  [REACT_EFFECT_SIMULATOR_ID]: lazy(
    () => import('./react-effect-simulator/component'),
  ) as ComponentType<HostProps>,
  [SEARCH_RACE_SIMULATOR_ID]: lazy(
    () => import('./search-race-simulator/component'),
  ) as ComponentType<HostProps>,
};

class InteractiveBoundary extends Component<
  { title: string; description: string | undefined; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render() {
    if (this.state.failed) {
      return (
        <InteractiveFallback
          title={this.props.title}
          description={this.props.description}
          message="教材の表示中にエラーが起きました。"
        />
      );
    }
    return this.props.children;
  }
}

export function InteractiveFallback({
  title,
  description,
  message,
}: {
  title: string;
  description: string | undefined;
  message: string;
}) {
  return (
    <div
      role="note"
      className="my-6 rounded-md border-l-4 border-warning bg-warning-soft px-4 py-3"
      data-testid="interactive-fallback"
    >
      <p className="text-xs font-semibold text-warning">教材を表示できません</p>
      <p className="mt-1 text-sm">{message}</p>
      <p className="mt-2 font-semibold">{title}</p>
      {description !== undefined ? <p className="mt-1 text-sm">{description}</p> : null}
    </div>
  );
}

export function InteractiveHost({ component, ...rest }: HostProps & { component: string }) {
  const View = COMPONENTS[component];
  if (View === undefined) {
    return (
      <InteractiveFallback
        title={rest.title}
        description={rest.description}
        message={`未対応の教材：${component}`}
      />
    );
  }
  return (
    <InteractiveBoundary title={rest.title} description={rest.description}>
      <Suspense fallback={<p className="my-6 text-sm text-muted">教材を読み込んでいます…</p>}>
        <View {...rest} />
      </Suspense>
    </InteractiveBoundary>
  );
}
