import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  DevicesService,
  type DeviceHistory,
  type DeviceSummary,
} from './devices.service.js';
import { HistoryQueryDto } from './history-query.dto.js';
import { resolveHistoryRange } from './history-range.js';

@Controller('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  list(): Promise<DeviceSummary[]> {
    return this.devices.list();
  }

  // The global ValidationPipe checks the query against HistoryQueryDto first
  // (400 on a bad date or bucket); resolveHistoryRange then checks the range.
  @Get(':id/readings')
  history(
    @Param('id') id: string,
    @Query() query: HistoryQueryDto,
  ): Promise<DeviceHistory> {
    return this.devices.history(id, resolveHistoryRange(query, Date.now()));
  }
}
