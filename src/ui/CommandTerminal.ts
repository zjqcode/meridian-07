export interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  keywords: string;
  run: () => void;
}

/**
 * Cybernetic Command Palette (Ctrl+K / Cmd+K / Header Button).
 * Fuzzy filters across navigation, style switching, 3D actions, snapshots & Hyper-Overdrive.
 */
export class CommandTerminal {
  private readonly modal = document.getElementById('cmd-modal') as HTMLElement;
  private readonly input = document.getElementById('cmd-input') as HTMLInputElement;
  private readonly listEl = document.getElementById('cmd-list') as HTMLElement;
  private readonly statusEl = document.getElementById('cmd-status') as HTMLElement;

  private items: CommandItem[] = [];
  private filtered: CommandItem[] = [];
  private activeIdx = 0;
  private isOpen = false;
  private readonly onClickSfx?: () => void;

  constructor(items: CommandItem[], onClickSfx?: () => void) {
    this.items = items;
    this.filtered = items;
    this.onClickSfx = onClickSfx;

    this.bindEvents();
    this.render();
  }

  private bindEvents(): void {
    document.getElementById('btn-cmd-palette')?.addEventListener('click', () => {
      this.open();
    });

    document.getElementById('btn-close-cmd')?.addEventListener('click', () => {
      this.close();
    });

    this.modal?.addEventListener('click', (e) => {
      if (e.target === this.modal) this.close();
    });

    this.input?.addEventListener('input', () => {
      const q = this.input.value.trim().toLowerCase();
      this.filtered = q
        ? this.items.filter(
            (it) =>
              it.label.toLowerCase().includes(q) ||
              it.group.toLowerCase().includes(q) ||
              it.keywords.toLowerCase().includes(q),
          )
        : this.items;
      this.activeIdx = 0;
      this.render();
    });

    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const inField = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (this.isOpen) this.close();
        else this.open();
        return;
      }

      if (!this.isOpen && !inField && e.key === '/') {
        e.preventDefault();
        this.open();
        return;
      }

      if (!this.isOpen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (this.filtered.length > 0) {
          this.activeIdx = (this.activeIdx + 1) % this.filtered.length;
          this.render();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (this.filtered.length > 0) {
          this.activeIdx = (this.activeIdx - 1 + this.filtered.length) % this.filtered.length;
          this.render();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.executeSelected();
      }
    });
  }

  public open(): void {
    if (!this.modal) return;
    this.isOpen = true;
    this.input.value = '';
    this.filtered = this.items;
    this.activeIdx = 0;
    this.render();
    this.modal.classList.add('is-open');
    this.modal.setAttribute('aria-hidden', 'false');
    this.onClickSfx?.();
    requestAnimationFrame(() => this.input?.focus());
  }

  public close(): void {
    if (!this.modal) return;
    this.isOpen = false;
    this.modal.classList.remove('is-open');
    this.modal.setAttribute('aria-hidden', 'true');
  }

  private executeSelected(): void {
    const item = this.filtered[this.activeIdx];
    if (!item) return;
    this.close();
    item.run();
  }

  private render(): void {
    if (!this.listEl) return;

    if (this.filtered.length === 0) {
      this.listEl.innerHTML = `<div class="cmd-empty">NO MATCHING DIRECTIVES // 请尝试 "ORBITAL" / "OVERDRIVE" / "NEBULA"</div>`;
      if (this.statusEl) this.statusEl.textContent = '0 COMMANDS MATCHED';
      return;
    }

    this.listEl.innerHTML = '';
    this.filtered.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cmd-row${idx === this.activeIdx ? ' is-selected' : ''}`;
      btn.dataset.cmdId = item.id;
      btn.innerHTML = `
        <span class="cmd-group">${item.group}</span>
        <span class="cmd-label">${item.label}</span>
        <span class="cmd-hint">${item.hint}</span>
      `;
      btn.addEventListener('mouseenter', () => {
        this.activeIdx = idx;
        this.listEl.querySelectorAll('.cmd-row').forEach((r, j) => {
          r.classList.toggle('is-selected', j === idx);
        });
      });
      btn.addEventListener('click', () => {
        this.activeIdx = idx;
        this.executeSelected();
      });
      this.listEl.appendChild(btn);
    });

    if (this.statusEl) {
      this.statusEl.textContent = `${this.filtered.length} DIRECTIVES ONLINE // ↑↓ SELECT · ↵ EXECUTE`;
    }
  }
}
