export function StepIndicator({ steps, activeIndex }: { steps: string[]; activeIndex: number }) {
  return (
    <ol className="step-indicator" aria-label="Progreso">
      {steps.map((step, index) => (
        <li
          key={step}
          className={
            "step-indicator__item" +
            (index === activeIndex ? " step-indicator__item--active" : "") +
            (index < activeIndex ? " step-indicator__item--done" : "")
          }
          aria-current={index === activeIndex ? "step" : undefined}
        >
          {step}
        </li>
      ))}
    </ol>
  );
}
