import { PanelTop, Pencil, Plus } from 'lucide-react';

export interface CustomPanelsPanelProps {
  onAdd: () => void;
}

/**
 * "My Custom Panels" — extra sections a creator bolts onto their own profile.
 *
 * There is no panel store behind this: nothing in the schema or the public
 * creator contract describes a user-defined section, so the affordance stays
 * disabled and says why rather than opening a form that saves nothing.
 */
export function CustomPanelsPanel({ onAdd }: CustomPanelsPanelProps) {
  return (
    <article className="studio-profile-panel">
      <div className="studio-profile-panel__head studio-profile-panel__head--bordered">
        <div className="studio-profile-panel__titles">
          <span className="studio-profile-panel__mark">
            <PanelTop size={17} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <h2 className="studio-profile-panel__title">My Custom Panels</h2>
        </div>
        <button
          type="button"
          className="studio-profile-panel__edit"
          onClick={onAdd}
          aria-label="Rename your custom panels"
        >
          <Pencil size={15} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      <div className="studio-profile-panel__body">
        <button type="button" className="studio-profile-drop" disabled onClick={onAdd}>
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Add a custom panel
        </button>
        <p className="studio-profile-drop__note">
          Custom panels are not available yet — there is nowhere to save one yet.
        </p>
      </div>
    </article>
  );
}
