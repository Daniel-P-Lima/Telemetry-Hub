// One icon, one name and one colour per room status. The summary at the top
// and the map use the same ones, so the summary doubles as the map's legend.
import type { FunctionalComponent } from 'vue';
import { Hourglass, Snowflake, TriangleAlert, WifiOff } from 'lucide-vue-next';
import { HOT_THRESHOLD_C, type RoomStatus } from './fleet';

export interface StatusMeta {
  icon: FunctionalComponent;
  /** Short name, used in the summary and on the detail panel. */
  label: string;
  /** What it means, in the operator's words. */
  meaning: string;
}

export const STATUS: Record<RoomStatus, StatusMeta> = {
  ok: {
    icon: Snowflake,
    label: 'Cold enough',
    meaning: `At or below the ${HOT_THRESHOLD_C} °C limit`,
  },
  warm: {
    icon: TriangleAlert,
    label: 'Too warm',
    meaning: `Above the ${HOT_THRESHOLD_C} °C limit. Check the door and the cooling`,
  },
  offline: {
    icon: WifiOff,
    label: 'No signal',
    meaning:
      'The sensor stopped reporting. The temperature shown is its last reading',
  },
  waiting: {
    icon: Hourglass,
    label: 'Waiting',
    meaning: 'This sensor has not sent a reading yet',
  },
};

/** The order the summary lists them in: what needs action first. */
export const STATUS_ORDER: RoomStatus[] = ['warm', 'offline', 'ok', 'waiting'];
