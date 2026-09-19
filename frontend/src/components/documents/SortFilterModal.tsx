import React from 'react';
import { X, Check, ArrowUpDown, Filter, RotateCcw } from 'lucide-react';

export interface SortConfig {
  field: string;
  direction: 'asc' | 'desc';
}

export interface FilterConfig {
  statuses: string[];
  fileTypes: string[];
  location: string;
}

interface SortFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  sortConfig: SortConfig;
  setSortConfig: React.Dispatch<React.SetStateAction<SortConfig>>;
  filterConfig: FilterConfig;
  setFilterConfig: React.Dispatch<React.SetStateAction<FilterConfig>>;
  onResetFilters: () => void;
  availableLocations: string[];
}

export const SortFilterModal: React.FC<SortFilterModalProps> = ({
  isOpen,
  onClose,
  sortConfig,
  setSortConfig,
  filterConfig,
  setFilterConfig,
  onResetFilters,
  availableLocations,
}) => {
  if (!isOpen) return null;

  const handleSortChange = (field: string) => {
    if (sortConfig.field === field) {
      setSortConfig({
        field,
        direction: sortConfig.direction === 'asc' ? 'desc' : 'asc',
      });
    } else {
      setSortConfig({ field, direction: 'asc' });
    }
  };

  const handleStatusToggle = (status: string) => {
    const current = [...filterConfig.statuses];
    const index = current.indexOf(status);
    if (index === -1) {
      current.push(status);
    } else {
      current.splice(index, 1);
    }
    setFilterConfig({ ...filterConfig, statuses: current });
  };

  const handleFileTypeToggle = (type: string) => {
    const current = [...filterConfig.fileTypes];
    const index = current.indexOf(type);
    if (index === -1) {
      current.push(type);
    } else {
      current.splice(index, 1);
    }
    setFilterConfig({ ...filterConfig, fileTypes: current });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog sort-filter-popup" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header compact">
          <div className="modal-header-title">
            <div className="modal-icon-badge filter">
              <Filter size={16} />
            </div>
            <div>
              <h3>Sort &amp; Filter Criteria</h3>
            </div>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Body with Sort on Left and Filter on Right */}
        <div className="modal-body sort-filter-split-grid">
          {/* Left Column: Sort */}
          <div className="filter-col sort-col">
            <div className="col-heading">
              <ArrowUpDown size={14} />
              <span>Sort By</span>
            </div>
            <div className="options-stack">
              {[
                { label: 'Well-ID', key: 'wellId' },
                { label: 'Uploaded At / Date', key: 'uploadedAt' },
                { label: 'Location', key: 'location' },
                { label: 'Measured Depth', key: 'depth' },
                { label: 'Status', key: 'status' },
              ].map((item) => {
                const isSelected = sortConfig.field === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`sort-option-item ${isSelected ? 'active' : ''}`}
                    onClick={() => handleSortChange(item.key)}
                  >
                    <span>{item.label}</span>
                    {isSelected && (
                      <span className="sort-direction-badge">
                        {sortConfig.direction === 'asc' ? '▲ ASC' : '▼ DESC'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Filter */}
          <div className="filter-col filter-options-col">
            <div className="col-heading">
              <Filter size={14} />
              <span>Filter By</span>
            </div>

            {/* Status Checkboxes */}
            <div className="filter-group">
              <div className="filter-group-title">Status:</div>
              <div className="checkbox-tags-wrap">
                {['Approved', 'Pending', 'Under Review', 'Flagged'].map((status) => {
                  const isChecked = filterConfig.statuses.includes(status);
                  return (
                    <button
                      key={status}
                      type="button"
                      className={`filter-tag-pill ${isChecked ? 'checked' : ''} ${status.toLowerCase().replace(/\s+/g, '-')}`}
                      onClick={() => handleStatusToggle(status)}
                    >
                      {isChecked && <Check size={11} />}
                      <span>{status}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* File Type Filter */}
            <div className="filter-group">
              <div className="filter-group-title">File Format:</div>
              <div className="checkbox-tags-wrap">
                {['PDF', 'JPG', 'PNG', 'DOCX'].map((type) => {
                  const isChecked = filterConfig.fileTypes.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      className={`filter-tag-pill type-pill ${isChecked ? 'checked' : ''}`}
                      onClick={() => handleFileTypeToggle(type)}
                    >
                      {isChecked && <Check size={11} />}
                      <span>{type}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Location Select */}
            <div className="filter-group">
              <div className="filter-group-title">Geological Basin:</div>
              <select
                className="filter-select-input"
                value={filterConfig.location || ''}
                onChange={(e) => setFilterConfig({ ...filterConfig, location: e.target.value })}
              >
                <option value="">All Basins &amp; Regions</option>
                {availableLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="modal-footer">
          <button type="button" className="btn-reset-filters" onClick={onResetFilters}>
            <RotateCcw size={13} />
            <span>Reset Defaults</span>
          </button>
          <button type="button" className="btn-apply-filters" onClick={onClose}>
            <span>Apply Filter &amp; Sort</span>
          </button>
        </div>
      </div>
    </div>
  );
};
