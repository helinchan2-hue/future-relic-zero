/**
 * index.js — 道具描述符聚合入口
 *
 * 静态 import 同目录 10 个环境数据文件（各导出 PROPS），
 * 聚合为 PROPS_BY_ENV 供 engine3d 按环境 ID 取用。
 *
 * 注意：这些数据文件由并行工程师分别编写；本文件只做纯数据聚合，
 * 零 import 之外不得引用任何运行时模块，模块顶层不得触碰 DOM。
 */

import { PROPS as hub } from './hub.js';
import { PROPS as apartment } from './apartment.js';
import { PROPS as birthday } from './birthday.js';
import { PROPS as oldtown } from './oldtown.js';
import { PROPS as command } from './command.js';
import { PROPS as hospital } from './hospital.js';
import { PROPS as b17corridor } from './b17corridor.js';
import { PROPS as b17core } from './b17core.js';
import { PROPS as dome } from './dome.js';
import { PROPS as city } from './city.js';

export const PROPS_BY_ENV = {
  hub,
  apartment,
  birthday,
  oldtown,
  command,
  hospital,
  b17corridor,
  b17core,
  dome,
  city,
};
