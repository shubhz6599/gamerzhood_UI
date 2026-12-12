import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const MAP: Record<string, { cls: string; text: string }> = {
  held: { cls: 'amber', text: 'On hold' },
  confirmed: { cls: 'green', text: 'Confirmed' },
  completed: { cls: 'cyan', text: 'Completed' },
  cancelled: { cls: 'red', text: 'Cancelled' },
  expired: { cls: '', text: 'Expired' },
  no_show: { cls: 'red', text: 'No-show' },
  partial: { cls: 'amber', text: 'Partial' },
};

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [class]="view().cls">{{ view().text }}</span>`,
})
export class StatusBadge {
  readonly status = input.required<string>();
  protected readonly view = computed(() => MAP[this.status()] ?? { cls: '', text: this.status() });
}
