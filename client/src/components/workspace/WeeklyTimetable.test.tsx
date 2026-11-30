import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WeeklyTimetable, demoWeek } from "./WeeklyTimetable";

describe("demo timetable", () => {
  it("shows six numbered periods across five weekday columns", () => {
    const html = renderToStaticMarkup(<WeeklyTimetable grouped={demoWeek} loading={false} enabled={false} onEdit={vi.fn()} onMove={vi.fn()} onDelete={vi.fn()} />);
    const grid = new DOMParser().parseFromString(html, "text/html");
    expect(Array.from(grid.querySelectorAll("thead th"), cell => cell.textContent)).toEqual(["Period", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
    expect(Array.from(grid.querySelectorAll('th[scope="row"]'), cell => cell.textContent)).toEqual(["1","2","3","4","5","6"]);
    expect(grid.querySelectorAll("tbody td button")).toHaveLength(30);
  });
});
