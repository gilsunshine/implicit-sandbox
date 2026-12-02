import "../styling/PythonConsole.css";

const PythonConsole = ({
    errors,
    editorWidth,
  }: {
    errors: string[];
    editorWidth: number;
  }) => {
    return (
      <div
        className="python-console"
        style={{ left: `${editorWidth + 20}px` }}
      >
        <div className="python-console-header">
          {errors.length === 1 ? "Python error" : `Python errors (${errors.length})`}
        </div>
        <div className="python-console-body">
          {errors.map((e, i) => (
            <pre key={i}>{e}</pre>
          ))}
        </div>
      </div>
    );
  };
  
  export default PythonConsole;