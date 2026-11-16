"""Matplotlib figures for Result objects (optional dependency)."""
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

# Fixed component -> categorical slot (color follows the entity in every panel).
# Eight-slot categorical palette (light mode); the plasma components share one slot.
COLORS = {
    'gcr': '#2a78d6', 'acr': '#2a78d6', 'sep': '#eb6834', 'trapped': '#1baf7a', 'albedo': '#eda100',
    'secondary': '#e87ba4', 'cxb': '#008300', 'solar': '#6250d6', 'flare': '#6250d6',
    'solar_wind': '#e34948', 'geo_plasma': '#e34948',
    # second-tier components reuse the slot of a component that never shares their panel, with a dash
    'jovian': '#eda100', 'solar_n': '#eb6834', 'trapped_acr': '#1baf7a', 'flare_hxr': '#6250d6',
    'flare_lines': '#6250d6',
}
DASH = {'flare': (0, (4, 2)), 'geo_plasma': (0, (4, 2)), 'acr': (0, (4, 2)), 'jovian': (0, (4, 2)),
        'solar_n': (0, (1, 1.5)), 'trapped_acr': (0, (4, 2)), 'flare_hxr': (0, (6, 2, 1, 2)),
        'flare_lines': (0, (1, 1.5))}
LABEL = {'gcr': 'GCR', 'acr': 'ACR (dashed)', 'sep': 'SEP', 'trapped': 'trapped (AP8/AE8)', 'albedo': 'atmospheric albedo',
         'secondary': 'secondary (splash/re-entrant)', 'cxb': 'cosmic X/γ background',
         'solar': 'Sun (quiet continuum)', 'flare': 'Sun (flare, dashed)', 'solar_wind': 'solar wind',
         'geo_plasma': 'GEO hot plasma (dashed)', 'jovian': 'Jovian electrons (dashed)',
         'solar_n': 'solar neutrons (dotted)', 'trapped_acr': 'trapped ACR (dashed)',
         'flare_hxr': 'flare hard X-rays (dash-dot)', 'flare_lines': 'flare γ lines (dotted)'}
INK, INK2, MUTED, GRID = '#0b0b0b', '#52514e', '#898781', '#e1e0d9'
PANELS = [('gamma', 'photons (X/γ, >1 keV)', 'MeV'), ('n', 'neutrons', 'MeV'), ('e-', 'electrons', 'MeV'),
          ('e+', 'positrons', 'MeV'), ('H', 'protons', 'MeV'), ('He', 'helium', 'MeV/n'),
          ('O', 'oxygen', 'MeV/n'), ('Fe', 'iron', 'MeV/n')]


def _style(ax):
    ax.set_facecolor('#fcfcfb')
    for s in ('top', 'right'):
        ax.spines[s].set_visible(False)
    for s in ('left', 'bottom'):
        ax.spines[s].set_color('#c3c2b7')
    ax.tick_params(colors=MUTED, labelcolor=INK2, labelsize=8)
    ax.grid(True, which='major', color=GRID, lw=0.6)


def plot_result(res, path, title=None):
    """Eight-panel figure of the differential spectra in a Result, by species and component; writes
    a PNG to `path` and returns the path."""
    fig, axs = plt.subplots(2, 4, figsize=(17, 8.2), facecolor='#fcfcfb')
    used = []
    for ax, (sp, name, unit) in zip(axs.ravel(), PANELS):
        _style(ax)
        ax.set_xscale('log'); ax.set_yscale('log')
        ax.set_title(name, color=INK, fontsize=10, loc='left')
        ax.set_xlabel('kinetic energy (%s)' % unit, color=INK2, fontsize=8)
        if sp not in res.data:
            ax.text(0.5, 0.5, 'none at this location', transform=ax.transAxes, ha='center', color=MUTED)
            continue
        E = res.E
        sel = E >= (1e-3 if sp == 'gamma' else 0)   # photon panel: X/gamma rays only (sunlight is in the CSV)
        tot = np.where(sel, res.total(sp), 0.0)
        ymax = np.nanmax(tot)
        if ymax <= 0:
            ax.text(0.5, 0.5, 'none at this location', transform=ax.transAxes, ha='center', color=MUTED)
            continue
        for c in res.components(sp):
            y = np.where(sel, res.data[sp][c], 0.0)
            if np.nanmax(y) <= ymax * 1e-12:
                continue
            ax.plot(E, np.where(y > 0, y, np.nan), color=COLORS.get(c, INK2), lw=1.8,
                    ls=DASH.get(c, '-'), label=LABEL.get(c, c), solid_capstyle='round')
            used.append(c)
        if len(res.components(sp)) > 1:
            ax.plot(E, np.where(tot > 0, tot, np.nan), color=INK, lw=0.9, label='total')
        ax.set_ylim(ymax * 1e-12, ymax * 5)
        nz = E[tot > ymax * 1e-12]
        if len(nz):
            ax.set_xlim(max(nz[0] / 2, E[0]), min(nz[-1] * 2, E[-1]))
    axs[0, 0].set_ylabel('omni flux  (cm⁻² s⁻¹ MeV⁻¹)', color=INK2, fontsize=9)
    axs[1, 0].set_ylabel('omni flux  (cm⁻² s⁻¹ MeV⁻¹ or (MeV/n)⁻¹)', color=INK2, fontsize=9)
    handles, labels, seen = [], [], set()
    for ax in axs.ravel():
        for h, l in zip(*ax.get_legend_handles_labels()):
            if l not in seen:
                seen.add(l); handles.append(h); labels.append(l)
    fig.legend(handles, labels, loc='lower center', ncol=min(len(labels), 6), frameon=False, fontsize=9,
               labelcolor=INK2)
    t = title or ', '.join('%s=%s' % kv for kv in res.meta.items())
    fig.suptitle(t, color=INK, fontsize=10, x=0.01, ha='left')
    fig.tight_layout(rect=(0, 0.06, 1, 0.96))
    fig.savefig(path, dpi=130)
    plt.close(fig)
    return path
