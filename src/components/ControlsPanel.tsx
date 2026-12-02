import React from 'react';
import "../styling/ControlsPanel.css";


type Props = {
  u_dt: number;
  setUDt: (value: number) => void;

  u_color: number;
  setUColor: (value: number) => void;

  u_alphaVal: number;
  setUAlphaVal: (value: number) => void;

  u_isoValue: number;
  setUIsoValue: (value: number) => void;

  u_crossSectionSize: { x: number; y: number; z: number };
  setUCrossSectionSize: (size: { x: number; y: number; z: number }) => void;

  renderMode: 'volume' | 'surface';
  setRenderMode: (mode: 'volume' | 'surface') => void;

  u_dim: number;
  setUDim: (res: number) => void;

  handleRunCode: () => void;
  handleSaveMesh: () => void;
  onClose: () => void;
};

const ControlsPanel: React.FC<Props> = ({
    u_dt,
    setUDt,
    u_color,
    setUColor,
    u_alphaVal,
    setUAlphaVal,
    u_isoValue,
    setUIsoValue,
    u_crossSectionSize,
    setUCrossSectionSize,
    renderMode,
    setRenderMode,
    u_dim,
    setUDim,
    handleSaveMesh,
    onClose,
  }) => {
  return (
    <div className="control-panel">
      <div className="control-header">
        <span className="control-title">Controls</span>
        <button className="control-close" onClick={onClose} aria-label="Close controls panel">×</button>
      </div>

      <section className="control-section">
        <h3>Cross section</h3>
        <Slider label="X" value={u_crossSectionSize.x} setValue={(x) => setUCrossSectionSize({ ...u_crossSectionSize, x })} min={-1.0} max={1.0} step={0.02} />
        <Slider label="Y" value={u_crossSectionSize.y} setValue={(y) => setUCrossSectionSize({ ...u_crossSectionSize, y })} min={-1.0} max={1.0} step={0.02} />
        <Slider label="Z" value={u_crossSectionSize.z} setValue={(z) => setUCrossSectionSize({ ...u_crossSectionSize, z })} min={-1.0} max={1.0} step={0.02} />
      </section>

      <section className="control-section">
        <h3>Render</h3>
        <Segmented
          name="renderMode"
          value={renderMode}
          onChange={setRenderMode}
          options={[{ value: "volume", label: "Volume" }, { value: "surface", label: "Surface" }]}
        />
        {renderMode === "volume" ? (
          <Slider label="Alpha" value={u_alphaVal} setValue={setUAlphaVal} min={0.00} max={10.00} step={0.01} />
        ) : (
          <>
            <Slider label="Step size" value={u_dt} setValue={setUDt} min={0.001} max={0.016} step={0.001} />
            <div className="control-row">
              <span className="control-label">Material</span>
              <Segmented
                name="materialMode"
                value={u_color}
                onChange={setUColor}
                options={[{ value: 0, label: "Normal" }, { value: 1, label: "Phong" }]}
              />
            </div>
          </>
        )}
        {/* Always shown: it also sets the level Save STL exports at. */}
        <Slider label="Iso value" value={u_isoValue} setValue={setUIsoValue} min={-1} max={1} step={0.01} />
      </section>

      <section className="control-section">
        <h3>Grid &amp; export</h3>
        <div className="control-row">
          <span className="control-label">Resolution</span>
          <Segmented
            name="resolution"
            value={u_dim}
            onChange={setUDim}
            options={[{ value: 128, label: "Low" }, { value: 256, label: "High" }]}
          />
        </div>
        <button className="control-primary" onClick={handleSaveMesh}>Save STL</button>
      </section>
    </div>
  );
};

type SegmentedProps<T extends string | number> = {
  name: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
};

/** Radio group styled as a segmented toggle (keeps native keyboard behaviour). */
function Segmented<T extends string | number>({ name, value, onChange, options }: SegmentedProps<T>) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map((opt) => (
        <label key={String(opt.value)} className={opt.value === value ? "active" : undefined}>
          <input
            type="radio"
            name={name}
            value={String(opt.value)}
            checked={opt.value === value}
            onChange={() => onChange(opt.value)}
          />
          {opt.label}
        </label>
      ))}
    </div>
  );
}

type SliderProps = {
    label: string;
    value: number;
    setValue: (value: number) => void;
    min: number;
    max: number;
    step: number;
  };

  const Slider: React.FC<SliderProps> = ({ label, value, setValue, min, max, step }) => {
    return (
      <label className="control-slider">
        <span className="control-label">{label}</span>
        <input
          type="range"
          className="custom-slider"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => setValue(parseFloat(e.target.value))}
        />
        <input
          type="number"
          className="control-number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            const num = parseFloat(e.target.value);
            if (!isNaN(num)) {
              setValue(num);
            }
          }}
        />
      </label>
    );
  };


export default ControlsPanel;
