"""Print the NFL season whose stats are current: the year of the latest opening Thursday (the Thursday after Labor Day).

Same rule as nflverse's nfl.get_current_season(roster=False), which nflverse-stats-refresh.yml uses to load the data,
and as statsSeason() in site/stats_workbench/stats_workbench.html. No install needed. Optional argument: a YYYY-MM-DD date.
"""
import datetime
import sys


def stats_season(day):
    first = datetime.date(day.year, 9, 1)
    labor_day = first + datetime.timedelta(days=(7 - first.weekday()) % 7)
    return day.year if day >= labor_day + datetime.timedelta(days=3) else day.year - 1


if __name__ == "__main__":
    print(stats_season(datetime.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1
                       else datetime.datetime.now(datetime.timezone.utc).date()))
