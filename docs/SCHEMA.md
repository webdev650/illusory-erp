# Illusory ERP — Database Schema Reference

> Auto-generated from `server/src/models/*.js` via `npm run docs:schema`. Do not edit manually.
> Total Mongoose models: **101**

## AccessGrant (`accessgrants`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `endAt` | Date | Yes | — | — | — |
| `endedBy` | String | No | `null` | enum: expiry, grantor_return, manual, policy,  | — |
| `endsOnGrantorReturn` | Boolean | No | `true` | — | — |
| `grantee` | ObjectId | Yes | — | ref: `User` | — |
| `grantor` | ObjectId | Yes | — | ref: `User` | — |
| `includeGrantorPersonal` | Boolean | No | `false` | — | — |
| `includes.modules` | Array | No | `fn()` | — | — |
| `includes.pages` | Array | No | `fn()` | — | — |
| `includes.permissions` | Array | No | `fn()` | — | — |
| `includeSensitive` | Boolean | No | `false` | — | — |
| `includeSuperAdminRecords` | Boolean | No | `false` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `lastUsedAt` | Date | No | `null` | — | — |
| `linkApprovalDelegation` | Boolean | No | `false` | — | — |
| `probationOverrideReason` | String | No | `""` | — | — |
| `reason` | String | Yes | — | — | — |
| `revokedAt` | Date | No | `null` | — | — |
| `revokedBy` | ObjectId | No | `null` | ref: `User` | — |
| `revokeReason` | String | No | `""` | — | — |
| `scope` | String | No | `"custom"` | enum: single_page, whole_module, admin_away, full_access, custom | — |
| `startAt` | Date | Yes | — | — | — |
| `status` | String | No | `"scheduled"` | enum: scheduled, active, expired, revoked | — |
| `updatedAt` | Date | No | — | — | — |
| `usageCount` | Number | No | `0` | — | — |

**Indexes (7)**:
- `{"grantor":1}`
- `{"grantee":1}`
- `{"startAt":1}`
- `{"endAt":1}`
- `{"status":1}`
- `{"grantee":1,"status":1,"startAt":1,"endAt":1}`
- `{"grantor":1,"status":1,"endsOnGrantorReturn":1}`

## AccessLog (`accesslogs`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `action` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `ip` | String | No | `""` | — | — |
| `isSensitiveReveal` | Boolean | No | `false` | — | — |
| `reason` | String | No | `""` | — | — |
| `resource` | String | Yes | — | — | — |
| `subject` | ObjectId | No | `null` | ref: `Employee` | — |
| `subjectEmail` | String | No | `""` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `userAgent` | String | No | `""` | — | — |
| `viewAsSession` | ObjectId | No | `null` | ref: `ViewAsSession` | — |
| `viewer` | ObjectId | Yes | — | ref: `User` | — |
| `viewerEmail` | String | No | `""` | — | — |
| `viewerEmployee` | ObjectId | No | `null` | ref: `Employee` | — |
| `viewerRole` | String | No | `""` | — | — |

**Indexes (5)**:
- `{"isSensitiveReveal":1}`
- `{"subject":1,"createdAt":-1}`
- `{"viewer":1,"createdAt":-1}`
- `{"createdAt":-1}`
- `{"subject":1,"isSensitiveReveal":1,"createdAt":-1}`

## ActiveTimer (`activetimers`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `description` | String | No | `""` | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `issue` | ObjectId | No | `null` | ref: `ProjectIssue` | — |
| `project` | ObjectId | No | `null` | ref: `Project` | — |
| `startedAt` | Date | Yes | `fn()` | — | — |
| `task` | ObjectId | No | `null` | ref: `Task` | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (1)**:
- `{"employee":1}` (unique)

## Announcement (`announcements`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `acknowledgements` | Array | No | `fn()` | — | — |
| `attachment.publicId` | String | No | `""` | — | — |
| `attachment.url` | String | No | `""` | — | — |
| `attachments` | Array | No | `fn()` | — | — |
| `audience` | String | No | `"all"` | enum: all, department, role, selected | — |
| `body` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | Yes | — | ref: `User` | — |
| `department` | ObjectId | No | `null` | ref: `Department` | — |
| `expiresAt` | Date | No | `null` | — | — |
| `pinned` | Boolean | No | `false` | — | — |
| `publishAt` | Date | No | `fn()` | — | — |
| `readReceipts` | Array | No | `fn()` | — | — |
| `requiresAcknowledgement` | Boolean | No | `false` | — | — |
| `role` | ObjectId | No | `null` | ref: `Role` | — |
| `selectedEmployees` | Array | No | `fn()` | — | — |
| `title` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (5)**:
- `{"audience":1}`
- `{"publishAt":1}`
- `{"expiresAt":1}`
- `{"pinned":-1,"publishAt":-1,"createdAt":-1}`
- `{"readReceipts.user":1}`

## ApprovalRequest (`approvalrequests`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `comments` | Array | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `currentStep` | Number | No | `1` | — | — |
| `dueDate` | Date | No | `null` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `metadata` | Mixed | No | `fn()` | — | ⚠ Mixed (unvalidated) |
| `referenceId` | ObjectId | Yes | — | — | — |
| `referenceModel` | String | Yes | — | — | — |
| `requestedBy` | ObjectId | Yes | — | ref: `Employee` | — |
| `returnComment` | String | No | `""` | — | — |
| `returnedAt` | Date | No | `null` | — | — |
| `slaHours` | Number | No | `48` | — | — |
| `status` | String | No | `"pending"` | enum: pending, approved, rejected, cancelled, returned | — |
| `steps` | Array | No | `fn()` | — | — |
| `timeline` | Array | No | `fn()` | — | — |
| `title` | String | No | `""` | — | — |
| `type` | String | Yes | — | enum: leave, expense, travel, asset, asset_request, regularization, timesheet, remote_work, partial_day, comp_off, letter, goal, meeting_room, release, profile_change, other | — |
| `updatedAt` | Date | No | — | — | — |
| `urgency` | String | No | `"on_time"` | enum: on_time, due_soon, overdue | — |
| `version` | Number | No | `1` | — | — |

**Indexes (11)**:
- `{"type":1}`
- `{"referenceId":1}`
- `{"requestedBy":1}`
- `{"status":1}`
- `{"dueDate":1}`
- `{"urgency":1}`
- `{"isDemo":1}`
- `{"status":1,"steps.approverEmployee":1,"createdAt":-1}`
- `{"status":1,"steps.approverRole":1,"createdAt":-1}`
- `{"requestedBy":1,"status":1,"createdAt":-1}`
- `{"type":1,"status":1,"createdAt":-1}`
- ⚠ **Unvalidated Mixed fields**: `metadata`

## Asset (`assets`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `assetTag` | String | No | — | — | — |
| `brand` | String | No | `""` | — | — |
| `category` | ObjectId | Yes | — | ref: `AssetCategory` | — |
| `condition` | String | No | `"new"` | enum: new, good, fair, poor | — |
| `createdAt` | Date | No | — | — | — |
| `currentAssignee` | ObjectId | No | `null` | ref: `Employee` | — |
| `customValues` | Map | No | `{}` | — | — |
| `customValues.$*` | Mixed | No | — | — | ⚠ Mixed (unvalidated) |
| `imei` | String | No | — | — | — |
| `invoiceFile.publicId` | String | No | `null` | — | — |
| `invoiceFile.url` | String | No | `null` | — | — |
| `invoiceNumber` | String | No | `""` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `location` | String | No | `"Studio (Bhubaneswar)"` | — | — |
| `model` | String | No | `""` | — | — |
| `name` | String | Yes | — | — | — |
| `notes` | String | No | `""` | — | — |
| `photos` | Array | No | `fn()` | — | — |
| `purchaseCost` | Number | No | `0` | — | — |
| `purchaseDate` | Date | No | — | — | — |
| `qrCodeValue` | String | No | — | — | — |
| `serialNumber` | String | No | — | — | — |
| `status` | String | No | `"available"` | enum: available, assigned, under_repair, lost, retired, disposed | — |
| `updatedAt` | Date | No | — | — | — |
| `vendor` | String | No | `""` | — | — |
| `warrantyExpiry` | Date | No | — | — | — |

**Indexes (7)**:
- `{"assetTag":1}` (unique)
- `{"category":1}`
- `{"serialNumber":1}`
- `{"warrantyExpiry":1}`
- `{"status":1}`
- `{"currentAssignee":1}`
- `{"isDeleted":1}`
- ⚠ **Unvalidated Mixed fields**: `customValues.$*`

## AssetAssignment (`assetassignments`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `acknowledgement.accepted` | Boolean | No | `false` | — | — |
| `acknowledgement.acceptedAt` | Date | No | — | — | — |
| `asset` | ObjectId | Yes | — | ref: `Asset` | — |
| `assignedAt` | Date | No | `fn()` | — | — |
| `assignedBy` | ObjectId | Yes | — | ref: `User` | — |
| `conditionAtIssue` | String | No | `"good"` | enum: new, good, fair, poor | — |
| `conditionAtReturn` | String | No | — | enum: new, good, fair, poor | — |
| `createdAt` | Date | No | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `expectedReturnDate` | Date | No | — | — | — |
| `issueNotes` | String | No | `""` | — | — |
| `receivedBy` | ObjectId | No | — | ref: `User` | — |
| `returnedAt` | Date | No | — | — | — |
| `returnNotes` | String | No | `""` | — | — |
| `status` | String | No | `"active"` | enum: active, returned, lost | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (3)**:
- `{"asset":1}`
- `{"employee":1}`
- `{"status":1}`

## AssetCategory (`assetcategories`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `code` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `customFields` | Array | No | `fn()` | — | — |
| `depreciationYears` | Number | No | — | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `name` | String | Yes | — | — | — |
| `type` | String | No | `"hardware"` | enum: hardware, software, furniture, vehicle, accessory, other | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"name":1}` (unique)
- `{"code":1}` (unique)

## AssetRequest (`assetrequests`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `approvalRequest` | ObjectId | No | — | ref: `ApprovalRequest` | — |
| `asset` | ObjectId | No | `null` | ref: `Asset` | — |
| `category` | ObjectId | Yes | — | ref: `AssetCategory` | — |
| `createdAt` | Date | No | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `neededBy` | Date | No | — | — | — |
| `reason` | String | Yes | — | — | — |
| `status` | String | No | `"pending"` | enum: pending, approved, rejected, fulfilled, cancelled | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"employee":1}`
- `{"status":1}`

## Attendance (`attendances`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `breaks` | Array | No | `fn()` | — | — |
| `checkIn` | Date | No | `null` | — | — |
| `checkOut` | Date | No | `null` | — | — |
| `createdAt` | Date | No | — | — | — |
| `date` | Date | Yes | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `lateMinutes` | Number | No | `0` | — | — |
| `lateReason` | String | No | `""` | enum: Transport issue, Personal commitment, Health, Weather, Other,  | — |
| `location` | String | No | `"Studio (Bhubaneswar)"` | — | — |
| `note` | String | No | `""` | — | — |
| `source` | String | No | `"web"` | enum: web, manual | — |
| `status` | String | No | `"absent"` | enum: present, absent, half_day, late, leave, holiday, weekend, wfh | — |
| `updatedAt` | Date | No | — | — | — |
| `workHours` | Number | No | `0` | — | — |

**Indexes (5)**:
- `{"employee":1}`
- `{"date":1}`
- `{"status":1}`
- `{"isDemo":1}`
- `{"employee":1,"date":1}` (unique)

## AttendanceLog (`attendancelogs`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `breakWarnings` | Array | No | `fn()` | — | — |
| `bulkActionId` | String | No | `null` | — | — |
| `changedBy` | ObjectId | No | `null` | ref: `User` | — |
| `createdAt` | Date | No | — | — | — |
| `date` | String | Yes | — | — | — |
| `device` | String | No | `""` | — | — |
| `deviceInfo` | String | No | `""` | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `ip` | String | No | `""` | — | — |
| `ipAddress` | String | No | `""` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `lateMinutes` | Number | No | `0` | — | — |
| `lateNote` | String | No | `null` | — | — |
| `lateReasonKey` | String | No | `null` | — | — |
| `lateReasonLabel` | String | No | `null` | — | — |
| `location` | String | No | `"Studio (Bhubaneswar)"` | — | — |
| `note` | String | No | `""` | — | — |
| `originalIntentTime` | Date | No | `null` | — | — |
| `retainedUntil` | Date | No | `fn()` | — | — |
| `source` | String | No | `"web"` | enum: web, manual, bulk, regularized | — |
| `time` | Date | Yes | — | — | — |
| `type` | String | Yes | — | enum: in, out, break_in, break_out | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (9)**:
- `{"employee":1}`
- `{"date":1}`
- `{"type":1}`
- `{"time":1}`
- `{"lateReasonKey":1}`
- `{"isDeleted":1}`
- `{"isDemo":1}`
- `{"bulkActionId":1}`
- `{"employee":1,"date":1,"isDeleted":1}`

## AttendancePolicy (`attendancepolicies`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `accrualProrateFirstMonth` | Boolean | No | `true` | — | — |
| `accrualStartRule` | String | No | `"from_joining_month"` | enum: from_joining_month, from_first_full_month, from_confirmation | — |
| `accrueDuringProbation` | Boolean | No | `false` | — | — |
| `annualLeaveMaxCarryDays` | Number | No | `4` | — | — |
| `attendanceLockedUpToDate` | Date | No | `null` | — | — |
| `attendanceSource` | String | No | `"web"` | enum: web, biometric_import | — |
| `autoCloseMissingClockOutAt` | String | No | `"19:00"` | — | — |
| `automationEnabled` | Boolean | No | `false` | — | — |
| `automationToggledAt` | Date | No | `null` | — | — |
| `automationToggledBy` | ObjectId | No | `null` | ref: `User` | — |
| `breakMinutes` | Number | No | `60` | — | — |
| `breakPunchingMandatory` | Boolean | No | `true` | — | — |
| `casualLeaveForwardMode` | String | No | `"lapse"` | enum: lapse, encash | — |
| `clockCutoffs.earlyDepartureHalfDayCutoff` | String | No | `"18:00"` | — | — |
| `clockCutoffs.earlyExitWindowEnd` | String | No | `"18:30"` | — | — |
| `clockCutoffs.earlyExitWindowStart` | String | No | `"18:00"` | — | — |
| `clockCutoffs.firstHalfLatestArrival` | String | No | `"14:00"` | — | — |
| `clockCutoffs.normalExitWindowStart` | String | No | `"18:30"` | — | — |
| `clockCutoffs.secondHalfEarliestDeparture` | String | No | `"14:00"` | — | — |
| `clockCutoffs.shiftEndTime` | String | No | `"18:45"` | — | — |
| `clockCutoffs.undefinedInAfter` | String | No | `"14:00"` | — | — |
| `compOffExpiryDays` | Number | No | `30` | — | — |
| `compOffPreApprovalRequired` | Boolean | No | `true` | — | — |
| `createdAt` | Date | No | — | — | — |
| `creditFullHoursAutomatically` | Boolean | No | `true` | — | — |
| `fullDayMinMinutes` | Number | No | `465` | — | — |
| `graceMinutes` | Number | No | `0` | — | — |
| `halfDayMinMinutes` | Number | No | `240` | — | — |
| `isDefault` | Boolean | No | `true` | — | — |
| `lateAfter` | Number | No | `0` | — | — |
| `lateAfterTime` | String | No | `"10:00"` | — | — |
| `latePenaltyMode` | String | No | `"flag_for_review"` | enum: flag_for_review, deduct_from_leave, deduct_salary | — |
| `lateThresholds.tier1_monitorMax` | Number | No | `2` | — | — |
| `lateThresholds.tier2_halfDayMax` | Number | No | `4` | — | — |
| `lateThresholds.tier2_halfDayMin` | Number | No | `3` | — | — |
| `lateThresholds.tier3_fullDayMin` | Number | No | `5` | — | — |
| `lunchBreak.end` | String | No | `"13:45"` | — | — |
| `lunchBreak.minutes` | Number | No | `45` | — | — |
| `lunchBreak.start` | String | No | `"13:00"` | — | — |
| `maxBackdateDays` | Number | No | `15` | — | — |
| `maxRegularizationsPerMonth` | Number | No | `2` | — | — |
| `minServiceFrom` | String | No | `"joining"` | enum: joining, confirmation | — |
| `minServiceMonths` | Number | No | `6` | — | — |
| `name` | String | No | `"Default Studio Policy"` | — | — |
| `noticeRules.annualLeaveDays` | Number | No | `14` | — | — |
| `noticeRules.casualLeaveHours` | Number | No | `24` | — | — |
| `noticeRules.sickLeaveDocConsecutiveDays` | Number | No | `2` | — | — |
| `noticeRules.sickLeaveDocSubmissionHours` | Number | No | `48` | — | — |
| `partialDayEnabled` | Boolean | No | `false` | — | — |
| `sandwichExemptionNoticeDays` | Number | No | `30` | — | — |
| `sandwichMode` | String | No | `"off"` | enum: off, flag_for_hr_review, auto_deduct | — |
| `teaBreak.end` | String | No | `"17:00"` | — | — |
| `teaBreak.minutes` | Number | No | `15` | — | — |
| `teaBreak.start` | String | No | `"16:00"` | — | — |
| `unverifiedSettings` | Array | No | `fn()` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `weekOffDays` | Array | No | `fn()` | — | — |

**Indexes (0)**:
- _None beyond default `_id` (⚠ consider indexing common query fields)_

## AttendanceRegularization (`attendanceregularizations`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `appliedBy` | ObjectId | No | `null` | ref: `User` | — |
| `approvalRequest` | ObjectId | No | — | ref: `ApprovalRequest` | — |
| `attendance` | ObjectId | No | `null` | ref: `Attendance` | — |
| `createdAt` | Date | No | — | — | — |
| `date` | Date | Yes | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isException` | Boolean | No | `false` | — | — |
| `punchType` | String | No | `"in"` | enum: in, out | — |
| `reason` | String | Yes | — | — | — |
| `requestedCheckIn` | Date | No | `null` | — | — |
| `requestedCheckOut` | Date | No | `null` | — | — |
| `requestedTime` | Date | No | `null` | — | — |
| `status` | String | No | `"pending"` | enum: pending, approved, rejected, cancelled | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (4)**:
- `{"employee":1}`
- `{"status":1}`
- `{"isException":1}`
- `{"isDemo":1}`

## AuditLog (`auditlogs`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `action` | String | Yes | — | — | — |
| `changes` | Mixed | No | `fn()` | — | ⚠ Mixed (unvalidated) |
| `createdAt` | Date | No | — | — | — |
| `entity` | String | Yes | — | — | — |
| `entityId` | Mixed | No | `null` | — | ⚠ Mixed (unvalidated) |
| `ip` | String | No | `""` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `user` | ObjectId | No | `null` | ref: `User` | — |
| `userEmail` | String | No | `"system"` | — | — |

**Indexes (3)**:
- `{"entity":1,"entityId":1}`
- `{"user":1}`
- `{"createdAt":-1}`
- ⚠ **Unvalidated Mixed fields**: `changes`, `entityId`

## AuthEvent (`authevents`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `browser` | String | No | `""` | — | — |
| `createdAt` | Date | No | — | — | — |
| `device` | String | No | `"Desktop Browser"` | — | — |
| `email` | String | Yes | — | — | — |
| `ip` | String | No | `""` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `os` | String | No | `""` | — | — |
| `reason` | String | No | `""` | — | — |
| `result` | String | Yes | — | enum: success, failure | — |
| `updatedAt` | Date | No | — | — | — |
| `user` | ObjectId | No | `null` | ref: `User` | — |

**Indexes (5)**:
- `{"user":1}`
- `{"email":1}`
- `{"result":1}`
- `{"isDemo":1}`
- `{"createdAt":1}` (TTL: 31536000s)

## AuthSettings (`authsettings`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `forgotPasswordMode` | String | No | `"both"` | enum: otp, link, both | sensitive |
| `idleTimeoutMinutesByRole.admin` | Number | No | `30` | — | — |
| `idleTimeoutMinutesByRole.employee` | Number | No | `0` | — | — |
| `idleTimeoutMinutesByRole.hr` | Number | No | `30` | — | — |
| `idleTimeoutMinutesByRole.it_admin` | Number | No | `0` | — | — |
| `idleTimeoutMinutesByRole.project_manager` | Number | No | `0` | — | — |
| `idleTimeoutMinutesByRole.sales` | Number | No | `0` | — | — |
| `idleTimeoutMinutesByRole.super_admin` | Number | No | `30` | — | — |
| `idleWarningMinutes` | Number | No | `2` | — | — |
| `keepMeSignedInDefault` | Boolean | No | `true` | — | — |
| `key` | String | No | `"default"` | — | — |
| `passwordExpiryDays` | Number | No | `0` | enum: 0, 90 | sensitive |
| `passwordExpiryWarningDays` | Number | No | `7` | — | sensitive |
| `persistentSessionDays` | Number | No | `30` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (1)**:
- `{"key":1}` (unique)

## BannerGreeting (`bannergreetings`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `order` | Number | No | `0` | — | — |
| `subtext` | String | No | `"Great to see you again! Let's make today productive."` | — | — |
| `template` | String | Yes | — | — | — |
| `timeOfDay` | String | No | `"any"` | enum: morning, afternoon, evening, any | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (0)**:
- _None beyond default `_id` (⚠ consider indexing common query fields)_

## BulkAction (`bulkactions`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `actionType` | String | Yes | — | enum: in, out, break_in, break_out | — |
| `affectedEmployees` | Array | No | `fn()` | — | — |
| `bulkActionId` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `date` | String | Yes | — | — | — |
| `details` | Array | No | `fn()` | — | — |
| `executedBy` | ObjectId | Yes | — | ref: `User` | — |
| `expiresAt` | Date | Yes | — | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isUndone` | Boolean | No | `false` | — | — |
| `logsCreated` | Array | No | `fn()` | — | — |
| `punchTime` | Date | Yes | — | — | — |
| `reason` | String | Yes | — | — | — |
| `summary.failedCount` | Number | No | `0` | — | — |
| `summary.requestedCount` | Number | No | `0` | — | — |
| `summary.skippedCount` | Number | No | `0` | — | — |
| `summary.succeededCount` | Number | No | `0` | — | — |
| `undoneAt` | Date | No | `null` | — | — |
| `undoneBy` | ObjectId | No | `null` | ref: `User` | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (5)**:
- `{"bulkActionId":1}` (unique)
- `{"date":1}`
- `{"isUndone":1}`
- `{"expiresAt":1}`
- `{"createdAt":-1,"isUndone":1}`

## Client (`clients`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `address` | String | No | — | — | — |
| `billingAddress.city` | String | No | — | — | — |
| `billingAddress.country` | String | No | `"India"` | — | — |
| `billingAddress.line1` | String | No | — | — | — |
| `billingAddress.line2` | String | No | — | — | — |
| `billingAddress.pincode` | String | No | — | — | — |
| `billingAddress.state` | String | No | — | — | — |
| `companyName` | String | No | — | — | sensitive |
| `contactPerson` | String | No | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | — | ref: `User` | — |
| `email` | String | No | — | — | — |
| `gstin` | String | No | — | — | — |
| `gstNumber` | String | No | — | — | — |
| `healthNotes` | String | No | — | — | — |
| `industry` | String | No | — | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isProtected` | Boolean | No | `false` | — | — |
| `isSample` | Boolean | No | `false` | — | — |
| `logo.publicId` | String | No | — | — | — |
| `logo.url` | String | No | — | — | — |
| `name` | String | Yes | — | — | — |
| `notes` | String | No | — | — | — |
| `owner` | ObjectId | No | — | ref: `Employee` | — |
| `panEncrypted` | String | No | — | — | sensitive |
| `panMasked` | String | No | — | — | sensitive |
| `phone` | String | No | — | — | — |
| `sharedWith` | Array | No | `fn()` | — | — |
| `shippingAddress.city` | String | No | — | — | — |
| `shippingAddress.country` | String | No | `"India"` | — | — |
| `shippingAddress.line1` | String | No | — | — | — |
| `shippingAddress.line2` | String | No | — | — | — |
| `shippingAddress.pincode` | String | No | — | — | — |
| `shippingAddress.state` | String | No | — | — | — |
| `size` | String | No | — | — | — |
| `state` | String | No | — | — | — |
| `status` | String | No | `"active"` | enum: prospect, active, past, inactive | — |
| `tags` | Array | No | `fn()` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `website` | String | No | — | — | — |

**Indexes (6)**:
- `{"gstin":1}`
- `{"owner":1}`
- `{"isProtected":1}`
- `{"status":1}`
- `{"isDeleted":1}`
- `{"name":"text","companyName":"text","email":"text"}`

## ClockInIntent (`clockinintents`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `date` | String | Yes | — | — | — |
| `device` | String | No | `""` | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `expiresAt` | Date | Yes | — | — | — |
| `intentId` | String | Yes | — | — | — |
| `ip` | String | No | `""` | — | — |
| `lateMinutes` | Number | No | `0` | — | — |
| `serverTime` | Date | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |
| `user` | ObjectId | Yes | — | ref: `User` | — |
| `userAgent` | String | No | `""` | — | — |

**Indexes (4)**:
- `{"intentId":1}` (unique)
- `{"employee":1}`
- `{"date":1}`
- `{"expiresAt":1}` (TTL: 0s)

## CompOffCredit (`compoffcredits`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `compOffRequest` | ObjectId | No | `null` | ref: `CompOffRequest` | — |
| `createdAt` | Date | No | — | — | — |
| `creditMinutes` | Number | Yes | `465` | — | — |
| `earnedDate` | Date | Yes | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `expiresAt` | Date | Yes | — | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `status` | String | No | `"active"` | enum: active, used, expired | — |
| `updatedAt` | Date | No | — | — | — |
| `usedMinutes` | Number | No | `0` | — | — |

**Indexes (5)**:
- `{"employee":1}`
- `{"expiresAt":1}`
- `{"status":1}`
- `{"isDemo":1}`
- `{"employee":1,"status":1,"expiresAt":1}`

## CompOffRequest (`compoffrequests`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `actualPresenceValidated` | Boolean | No | `false` | — | — |
| `appliedBy` | ObjectId | No | `null` | ref: `User` | — |
| `approvalRequest` | ObjectId | No | — | ref: `ApprovalRequest` | — |
| `createdAt` | Date | No | — | — | — |
| `creditDays` | Number | No | `1` | — | — |
| `creditMinutes` | Number | No | `465` | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isManagementInstructed` | Boolean | No | `false` | — | — |
| `isPreApproved` | Boolean | No | `true` | — | — |
| `managementInstructionReason` | String | No | `""` | — | — |
| `reason` | String | Yes | — | — | — |
| `status` | String | No | `"pending"` | enum: pending, approved, rejected, cancelled | — |
| `updatedAt` | Date | No | — | — | — |
| `workedDate` | Date | Yes | — | — | — |
| `workedMinutes` | Number | No | `465` | — | — |

**Indexes (4)**:
- `{"employee":1}`
- `{"status":1}`
- `{"isDemo":1}`
- `{"employee":1,"workedDate":1,"status":1}`

## CompanyFaq (`companyfaqs`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `answer` | String | Yes | — | — | — |
| `category` | String | No | `"General"` | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `isPublished` | Boolean | No | `true` | — | — |
| `isSample` | Boolean | No | `false` | — | — |
| `order` | Number | No | `0` | — | — |
| `question` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"category":1}`
- `{"isPublished":1}`

## CompanyPolicy (`companypolicies`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `acknowledgements` | Array | No | `fn()` | — | — |
| `attachmentName` | String | No | `""` | — | — |
| `attachmentPublicId` | String | No | `""` | — | — |
| `attachmentUrl` | String | No | `""` | — | — |
| `category` | String | No | `"General"` | — | — |
| `code` | String | Yes | — | — | — |
| `content` | String | No | `""` | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `document` | ObjectId | No | `null` | ref: `LibraryDocument` | — |
| `effectiveDate` | Date | No | `fn()` | — | — |
| `isPublished` | Boolean | No | `true` | — | — |
| `isSample` | Boolean | No | `false` | — | — |
| `reminderSentAt` | Date | No | `null` | — | — |
| `requiresAcknowledgement` | Boolean | No | `true` | — | — |
| `summary` | String | No | `""` | — | — |
| `title` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |
| `version` | String | No | `"1.0"` | — | — |

**Indexes (4)**:
- `{"code":1}` (unique)
- `{"category":1}`
- `{"isPublished":1}`
- `{"acknowledgements.employee":1}`

## Counter (`counters`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `prefix` | String | No | `""` | — | — |
| `seq` | Number | No | `0` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `year` | Number | No | `null` | — | — |

**Indexes (0)**:
- _None beyond default `_id` (⚠ consider indexing common query fields)_

## CriticalDate (`criticaldates`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `date` | Date | Yes | — | — | — |
| `dateStr` | String | Yes | — | — | — |
| `department` | ObjectId | No | `null` | ref: `Department` | — |
| `description` | String | No | `""` | — | — |
| `title` | String | Yes | — | — | — |
| `type` | String | No | `"event"` | enum: shoot, client_milestone, deadline, event, other | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (3)**:
- `{"date":1}`
- `{"dateStr":1}`
- `{"dateStr":1,"department":1}`

## CrmActivity (`crmactivities`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `account` | ObjectId | No | — | ref: `Client` | — |
| `activityAt` | Date | No | `fn()` | — | — |
| `attachments` | Array | No | `fn()` | — | — |
| `contact` | ObjectId | No | — | ref: `CrmContact` | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | — | ref: `User` | — |
| `deal` | ObjectId | No | — | ref: `CrmDeal` | — |
| `done` | Boolean | No | `false` | — | — |
| `doneAt` | Date | No | — | — | — |
| `dueDate` | Date | No | — | — | — |
| `durationMinutes` | Number | No | `0` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isProtected` | Boolean | No | `false` | — | — |
| `lead` | ObjectId | No | — | ref: `CrmLead` | — |
| `linkedMeeting` | ObjectId | No | — | ref: `Meeting` | — |
| `notes` | String | No | — | — | — |
| `outcome` | String | No | — | — | — |
| `owner` | ObjectId | No | — | ref: `Employee` | — |
| `reminderSent` | Boolean | No | `false` | — | — |
| `sharedWith` | Array | No | `fn()` | — | — |
| `subject` | String | Yes | — | — | — |
| `type` | String | Yes | — | enum: call, meeting, email, WhatsApp, note, task, site visit | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (12)**:
- `{"type":1}`
- `{"activityAt":1}`
- `{"dueDate":1}`
- `{"lead":1}`
- `{"contact":1}`
- `{"account":1}`
- `{"deal":1}`
- `{"owner":1}`
- `{"isProtected":1}`
- `{"done":1}`
- `{"isDeleted":1}`
- `{"owner":1,"done":1,"dueDate":1}`

## CrmContact (`crmcontacts`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `account` | ObjectId | Yes | — | ref: `Client` | — |
| `birthday` | Date | No | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | — | ref: `User` | — |
| `email` | String | No | — | — | — |
| `isDecisionMaker` | Boolean | No | `false` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isProtected` | Boolean | No | `false` | — | — |
| `name` | String | Yes | — | — | — |
| `notes` | String | No | — | — | — |
| `owner` | ObjectId | No | — | ref: `Employee` | — |
| `phone` | String | No | — | — | — |
| `preferredChannel` | String | No | `"email"` | enum: email, phone, whatsapp, meeting | — |
| `role` | String | No | — | — | — |
| `sharedWith` | Array | No | `fn()` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `whatsapp` | String | No | — | — | — |

**Indexes (7)**:
- `{"email":1}`
- `{"phone":1}`
- `{"account":1}`
- `{"owner":1}`
- `{"isProtected":1}`
- `{"isDeleted":1}`
- `{"name":"text","email":"text","phone":"text"}`

## CrmDeal (`crmdeals`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `account` | ObjectId | Yes | — | ref: `Client` | — |
| `competitors` | Array | No | `fn()` | — | — |
| `contact` | ObjectId | No | — | ref: `CrmContact` | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | — | ref: `User` | — |
| `currency` | String | No | `"INR"` | — | — |
| `dealNo` | String | Yes | — | — | — |
| `expectedCloseDate` | Date | No | — | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isProtected` | Boolean | No | `false` | — | — |
| `linkedProject` | ObjectId | No | — | ref: `Project` | — |
| `linkedQuotation` | ObjectId | No | — | — | — |
| `lostReason` | String | No | — | — | — |
| `nextStep` | String | No | — | — | — |
| `owner` | ObjectId | No | — | ref: `Employee` | — |
| `pipeline` | String | No | `"Projects"` | — | — |
| `probability` | Number | No | `10` | — | — |
| `serviceLines` | Array | No | `fn()` | — | — |
| `sharedWith` | Array | No | `fn()` | — | — |
| `sourceLead` | ObjectId | No | — | ref: `CrmLead` | — |
| `stage` | String | No | `"New"` | — | — |
| `stageEnteredAt` | Date | No | `fn()` | — | — |
| `stageHistory` | Array | No | `fn()` | — | — |
| `title` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |
| `valuePaise` | Number | No | `0` | — | — |
| `wonReason` | String | No | — | — | — |

**Indexes (10)**:
- `{"dealNo":1}` (unique)
- `{"account":1}`
- `{"owner":1}`
- `{"isProtected":1}`
- `{"expectedCloseDate":1}`
- `{"pipeline":1}`
- `{"stage":1}`
- `{"isDeleted":1}`
- `{"title":"text","dealNo":"text"}`
- `{"owner":1,"pipeline":1,"stage":1,"isDeleted":1}`

## CrmLead (`crmleads`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `budgetMaxPaise` | Number | No | `0` | — | — |
| `budgetMinPaise` | Number | No | `0` | — | — |
| `campaign` | String | No | — | — | — |
| `company` | String | No | — | — | sensitive |
| `consent.given` | Boolean | No | `false` | — | — |
| `consent.note` | String | No | — | — | — |
| `consent.recordedAt` | Date | No | — | — | — |
| `consent.source` | String | No | — | — | — |
| `convertedTo.account` | ObjectId | No | — | ref: `Client` | — |
| `convertedTo.contact` | ObjectId | No | — | ref: `CrmContact` | — |
| `convertedTo.convertedAt` | Date | No | — | — | — |
| `convertedTo.convertedBy` | ObjectId | No | — | ref: `User` | — |
| `convertedTo.deal` | ObjectId | No | — | ref: `CrmDeal` | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | — | ref: `User` | — |
| `createdFrom` | String | No | `"manual"` | enum: manual, website, import, referral | — |
| `designation` | String | No | — | — | — |
| `duplicateOf` | ObjectId | No | `null` | ref: `CrmLead` | — |
| `email` | String | No | — | — | — |
| `history` | Array | No | `fn()` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isProtected` | Boolean | No | `false` | — | — |
| `leadNo` | String | Yes | — | — | — |
| `location` | String | No | — | — | — |
| `lostReason` | String | No | — | — | — |
| `name` | String | Yes | — | — | — |
| `notes` | String | No | — | — | — |
| `owner` | ObjectId | No | — | ref: `Employee` | — |
| `phone` | String | No | — | — | — |
| `referredByEmployee` | ObjectId | No | — | ref: `Employee` | — |
| `score` | Number | No | `0` | — | — |
| `serviceInterest` | Array | No | `fn()` | — | — |
| `sharedWith` | Array | No | `fn()` | — | — |
| `source` | String | No | `"website form"` | — | — |
| `status` | String | No | `"new"` | enum: new, contacted, qualified, nurturing, unqualified, converted, lost | — |
| `tags` | Array | No | `fn()` | — | — |
| `timeline` | String | No | — | — | — |
| `updatedAt` | Date | No | — | — | — |
| `utm.campaign` | String | No | — | — | — |
| `utm.content` | String | No | — | — | — |
| `utm.medium` | String | No | — | — | — |
| `utm.source` | String | No | — | — | — |
| `utm.term` | String | No | — | — | — |

**Indexes (10)**:
- `{"leadNo":1}` (unique)
- `{"email":1}`
- `{"phone":1}`
- `{"source":1}`
- `{"owner":1}`
- `{"isProtected":1}`
- `{"status":1}`
- `{"isDeleted":1}`
- `{"name":"text","company":"text","email":"text","leadNo":"text"}`
- `{"owner":1,"status":1,"isDeleted":1}`

## CrmSettings (`crmsettings`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `assignmentRules` | Array | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `key` | String | No | `"default"` | — | — |
| `leadSources` | Array | No | `fn()` | — | — |
| `lostReasons` | Array | No | `fn()` | — | — |
| `pipelines` | Array | No | `fn()` | — | — |
| `roundRobinIndex` | Number | No | `0` | — | — |
| `roundRobinPool` | Array | No | `fn()` | — | — |
| `salesCanSeeTeamTotals` | Boolean | No | `false` | — | — |
| `scoringRules` | Array | No | `fn()` | — | — |
| `serviceCatalogue` | Array | No | `fn()` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (1)**:
- `{"key":1}` (unique)

## Delegation (`delegations`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `approver` | ObjectId | Yes | — | ref: `Employee` | — |
| `createdAt` | Date | No | — | — | — |
| `delegate` | ObjectId | Yes | — | ref: `Employee` | — |
| `fromDate` | Date | Yes | — | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `reason` | String | No | `""` | — | — |
| `toDate` | Date | Yes | — | — | — |
| `types` | Array | No | `fn()` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"approver":1}`
- `{"approver":1,"isActive":1,"fromDate":1,"toDate":1}`

## Department (`departments`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `code` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `description` | String | No | `""` | — | — |
| `head` | ObjectId | No | `null` | ref: `Employee` | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `name` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"code":1}` (unique)
- `{"isDeleted":1}`

## Designation (`designations`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `code` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `department` | ObjectId | No | `null` | ref: `Department` | — |
| `description` | String | No | `""` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `name` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (3)**:
- `{"isDeleted":1}`
- `{"isDemo":1}`
- `{"code":1}` (unique, partial)

## Employee (`employees`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `bank.accountHolder` | String | No | `""` | — | sensitive |
| `bank.accountNumber` | String | No | `""` | — | sensitive |
| `bank.bankName` | String | No | `""` | — | sensitive |
| `bank.ifsc` | String | No | `""` | — | sensitive |
| `certifications` | Array | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `documents` | Array | No | `fn()` | — | — |
| `education` | Array | No | `fn()` | — | — |
| `emergencyContacts` | Array | No | `fn()` | — | — |
| `employeeId` | String | No | — | — | — |
| `employment.attendanceTracked` | Boolean | No | `true` | — | — |
| `employment.biometricId` | String | No | `""` | — | — |
| `employment.confirmationDate` | Date | No | `null` | — | — |
| `employment.dateOfJoining` | Date | No | `fn()` | — | — |
| `employment.dateOfLeaving` | Date | No | `null` | — | — |
| `employment.department` | ObjectId | Yes | — | ref: `Department` | — |
| `employment.designation` | String | Yes | — | — | — |
| `employment.employeeType` | String | No | `"Full-Time"` | enum: Full-Time, Part-Time, Contract, Intern | — |
| `employment.isConfirmationDateVerified` | Boolean | No | `false` | — | — |
| `employment.isStatusVerified` | Boolean | No | `false` | — | — |
| `employment.noticePeriodDays` | Number | No | `30` | — | — |
| `employment.probationEndDate` | Date | No | `null` | — | — |
| `employment.referredBy` | ObjectId | No | `null` | ref: `Employee` | — |
| `employment.remoteWorkAllowed` | Boolean | No | `true` | — | — |
| `employment.reportingManager` | ObjectId | No | `null` | ref: `Employee` | — |
| `employment.shift` | ObjectId | No | `null` | ref: `Shift` | — |
| `employment.sourceOfHire` | String | No | `"Direct"` | — | — |
| `employment.team` | String | No | `"General"` | — | — |
| `employment.workMode` | String | No | `"On-site"` | enum: On-site, Remote, Hybrid | — |
| `exit.fnfStatus` | String | No | `"N/A"` | enum: Pending, Processed, Paid, N/A | — |
| `exit.lastWorkingDay` | Date | No | `null` | — | — |
| `exit.reason` | String | No | `""` | — | — |
| `exit.resignationDate` | Date | No | `null` | — | — |
| `exit.type` | String | No | `""` | enum: Resignation, Termination, Retirement, End of Contract, Other,  | — |
| `experience` | Array | No | `fn()` | — | — |
| `family` | Array | No | `fn()` | — | — |
| `history` | Array | No | `fn()` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isProtected` | Boolean | No | `false` | — | — |
| `personal.bloodGroup` | String | No | `"Unknown"` | enum: A+, A-, B+, B-, AB+, AB-, O+, O-, Unknown | — |
| `personal.currentAddress` | Embedded | No | — | — | — |
| `personal.dob` | Date | No | `null` | — | — |
| `personal.firstName` | String | Yes | — | — | — |
| `personal.gender` | String | No | `"Prefer not to say"` | enum: Male, Female, Other, Prefer not to say | — |
| `personal.lastName` | String | Yes | — | — | — |
| `personal.maritalStatus` | String | No | `"Single"` | enum: Single, Married, Divorced, Widowed, Other | — |
| `personal.officialEmail` | String | Yes | — | — | — |
| `personal.permanentAddress` | Embedded | No | — | — | — |
| `personal.personalEmail` | String | No | `""` | — | — |
| `personal.phone` | String | Yes | — | — | — |
| `personal.photo.publicId` | String | No | `""` | — | — |
| `personal.photo.url` | String | No | `""` | — | — |
| `salary.allowances` | Number | No | `0` | — | sensitive |
| `salary.basic` | Number | No | `0` | — | sensitive |
| `salary.ctc` | Number | No | `0` | — | sensitive |
| `salary.hra` | Number | No | `0` | — | sensitive |
| `scheduledChanges` | Array | No | `fn()` | — | — |
| `skills` | Array | No | `fn()` | — | — |
| `status` | String | No | `"active"` | enum: active, probation, notice, resigned, terminated, inactive | — |
| `statusHistory` | Array | No | `fn()` | — | — |
| `statutory.aadhaar` | String | No | `""` | — | sensitive |
| `statutory.esiNumber` | String | No | `""` | — | — |
| `statutory.pan` | String | No | `""` | — | sensitive |
| `statutory.uan` | String | No | `""` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (9)**:
- `{"employeeId":1}` (unique)
- `{"status":1}`
- `{"personal.officialEmail":1}` (unique)
- `{"employment.attendanceTracked":1}`
- `{"employment.remoteWorkAllowed":1}`
- `{"isDeleted":1}`
- `{"isProtected":1}`
- `{"isDemo":1}`
- `{"personal.firstName":"text","personal.lastName":"text","personal.officialEmail":"text"}`

## EmployeeSalary (`employeesalaries`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `allowancesPaise` | Number | No | `0` | — | — |
| `basicPaise` | Number | Yes | — | — | — |
| `bonusPaise` | Number | No | `0` | — | — |
| `createdAt` | Date | No | — | — | — |
| `effectiveFrom` | Date | No | `fn()` | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `esiPaise` | Number | No | `0` | — | — |
| `hraPaise` | Number | No | `0` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `pfPaise` | Number | No | `0` | — | — |
| `ptPaise` | Number | No | `0` | — | — |
| `structure` | ObjectId | No | `null` | ref: `SalaryStructure` | — |
| `tdsPaise` | Number | No | `0` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `updatedBy` | ObjectId | No | `null` | ref: `User` | — |

**Indexes (2)**:
- `{"employee":1}` (unique)
- `{"isDemo":1}`

## ExitClearance (`exitclearances`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `checklist` | Array | No | `fn()` | — | — |
| `clearedAt` | Date | No | — | — | — |
| `clearedBy` | ObjectId | No | — | ref: `User` | — |
| `createdAt` | Date | No | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `initiatedAt` | Date | No | `fn()` | — | — |
| `status` | String | No | `"pending"` | enum: pending, cleared | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"employee":1}` (unique)
- `{"status":1}`

## Goal (`goals`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `approvalRequest` | ObjectId | No | `null` | ref: `ApprovalRequest` | — |
| `comments` | Array | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `description` | String | No | `""` | — | — |
| `dueDate` | Date | Yes | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `keyResults` | Array | No | `fn()` | — | — |
| `linkedProjects` | Array | No | `fn()` | — | — |
| `parentGoal` | ObjectId | No | `null` | ref: `Goal` | — |
| `progressPercentage` | Number | No | `0` | — | — |
| `progressUpdates` | Array | No | `fn()` | — | — |
| `status` | String | No | `"draft"` | enum: draft, pending_approval, active, at_risk, completed, cancelled | — |
| `title` | String | Yes | — | — | — |
| `type` | String | No | `"individual"` | enum: individual, team, company | — |
| `updatedAt` | Date | No | — | — | — |
| `visibility` | String | No | `"team"` | enum: private, team, company | — |
| `weight` | Number | No | `1` | — | — |

**Indexes (3)**:
- `{"employee":1}`
- `{"type":1}`
- `{"status":1}`

## GrantActionLog (`grantactionlogs`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `action` | String | Yes | — | — | — |
| `actor` | ObjectId | Yes | — | ref: `User` | — |
| `afterRef` | String | No | `""` | — | — |
| `beforeRef` | String | No | `""` | — | — |
| `createdAt` | Date | No | — | — | — |
| `grant` | ObjectId | Yes | — | ref: `AccessGrant` | — |
| `grantor` | ObjectId | Yes | — | ref: `User` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `resource` | String | Yes | — | — | — |
| `summary` | String | No | `""` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (3)**:
- `{"grant":1}`
- `{"grantor":1,"createdAt":-1}`
- `{"grant":1,"createdAt":-1}`

## Holiday (`holidays`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `date` | Date | Yes | — | — | — |
| `description` | String | No | `""` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isSample` | Boolean | No | `false` | — | — |
| `name` | String | Yes | — | — | — |
| `type` | String | No | `"festival"` | enum: national, festival, optional, restricted | — |
| `updatedAt` | Date | No | — | — | — |
| `year` | Number | Yes | — | — | — |

**Indexes (4)**:
- `{"date":1}`
- `{"year":1}`
- `{"isDemo":1}`
- `{"date":1,"year":1}`

## IssuedLetter (`issuedletters`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `approvalRequest` | ObjectId | No | `null` | ref: `ApprovalRequest` | — |
| `candidate.designation` | String | No | `""` | — | — |
| `candidate.email` | String | No | `""` | — | — |
| `candidate.name` | String | No | `""` | — | — |
| `candidate.phone` | String | No | `""` | — | — |
| `category` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `currentVersion` | Number | No | `1` | — | — |
| `documentHash` | String | No | `""` | — | — |
| `eAcknowledge.accepted` | Boolean | No | `false` | — | — |
| `eAcknowledge.acceptedAt` | Date | No | `null` | — | — |
| `eAcknowledge.ipAddress` | String | No | `""` | — | — |
| `eAcknowledge.required` | Boolean | No | `false` | — | — |
| `eAcknowledge.userAgent` | String | No | `""` | — | — |
| `employee` | ObjectId | No | `null` | ref: `Employee` | — |
| `expiresAt` | Date | No | `null` | — | — |
| `extraFields` | Mixed | No | `fn()` | — | ⚠ Mixed (unvalidated) |
| `isDemo` | Boolean | No | `false` | — | — |
| `issuedAt` | Date | No | `null` | — | — |
| `issuedBy` | ObjectId | No | `null` | ref: `User` | — |
| `pdfUrl` | String | No | `""` | — | — |
| `qrCodeDataUrl` | String | No | `""` | — | — |
| `refNo` | String | Yes | — | — | — |
| `renderedBody` | String | Yes | — | — | — |
| `revocationReason` | String | No | `""` | — | — |
| `revokedAt` | Date | No | `null` | — | — |
| `revokedBy` | ObjectId | No | `null` | ref: `User` | — |
| `status` | String | No | `"draft"` | enum: draft, pending_approval, approved, issued, revoked, expired | — |
| `template` | ObjectId | Yes | — | ref: `LetterTemplate` | — |
| `templateVersion` | Number | No | `1` | — | — |
| `title` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |
| `verificationToken` | String | Yes | — | — | sensitive |
| `versions` | Array | No | `fn()` | — | — |

**Indexes (10)**:
- `{"refNo":1}` (unique)
- `{"template":1}`
- `{"category":1}`
- `{"employee":1}`
- `{"status":1}`
- `{"verificationToken":1}` (unique)
- `{"expiresAt":1}`
- `{"isDemo":1}`
- `{"employee":1,"status":1,"createdAt":-1}`
- `{"category":1,"status":1,"createdAt":-1}`
- ⚠ **Unvalidated Mixed fields**: `extraFields`

## KnowledgeArticle (`knowledgearticles`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `body` | String | Yes | — | — | — |
| `category` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `helpfulCount` | Number | No | `0` | — | — |
| `isPublished` | Boolean | No | `true` | — | — |
| `isSample` | Boolean | No | `false` | — | — |
| `notHelpfulCount` | Number | No | `0` | — | — |
| `slug` | String | Yes | — | — | — |
| `summary` | String | No | `""` | — | — |
| `tags` | Array | No | `fn()` | — | — |
| `title` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |
| `updatedBy` | ObjectId | No | `null` | ref: `User` | — |

**Indexes (4)**:
- `{"slug":1}` (unique)
- `{"category":1}`
- `{"isPublished":1}`
- `{"title":"text","summary":"text","tags":"text","category":"text"}`

## LatePenaltyRecord (`latepenaltyrecords`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `auditHistory` | Array | No | `fn()` | — | — |
| `checkInTime` | Date | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `date` | Date | Yes | — | — | — |
| `dateStr` | String | Yes | — | — | — |
| `deductionTier` | String | No | `"none"` | enum: none, half_day, full_day | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `entryNumberInMonth` | Number | Yes | — | — | — |
| `excuseReference` | ObjectId | No | `null` | — | — |
| `excuseType` | String | No | `"none"` | enum: none, regularization, partial_day, hr_waiver | — |
| `isExcused` | Boolean | No | `false` | — | — |
| `lateMinutes` | Number | Yes | — | — | — |
| `month` | Number | Yes | — | — | — |
| `penaltyMode` | String | No | `"flag_for_review"` | enum: flag_for_review, deduct_from_leave, deduct_salary | — |
| `reviewedAt` | Date | No | `null` | — | — |
| `reviewedBy` | ObjectId | No | `null` | ref: `User` | — |
| `reviewReason` | String | No | `""` | — | — |
| `status` | String | No | `"pending_hr_review"` | enum: pending_hr_review, approved, waived, modified | — |
| `updatedAt` | Date | No | — | — | — |
| `year` | Number | Yes | — | — | — |

**Indexes (10)**:
- `{"employee":1}`
- `{"date":1}`
- `{"dateStr":1}`
- `{"month":1}`
- `{"year":1}`
- `{"deductionTier":1}`
- `{"status":1}`
- `{"isExcused":1}`
- `{"employee":1,"year":1,"month":1}`
- `{"dateStr":1,"employee":1}` (unique)

## LateReasonOption (`latereasonoptions`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `emoji` | String | Yes | — | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `key` | String | Yes | — | — | — |
| `label` | String | Yes | — | — | — |
| `order` | Number | No | `0` | — | — |
| `requiresNote` | Boolean | No | `false` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"key":1}` (unique)
- `{"isActive":1}`

## LeaveBalance (`leavebalances`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `allocated` | Number | No | `0` | — | — |
| `carried` | Number | No | `0` | — | — |
| `carriedForwardMinutes` | Number | No | `0` | — | — |
| `carriedInMinutes` | Number | No | `0` | — | — |
| `closingMinutes` | Number | No | `0` | — | — |
| `createdAt` | Date | No | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `encashedMinutes` | Number | No | `0` | — | — |
| `entitlementMinutes` | Number | No | `0` | — | — |
| `forwardType` | String | No | `"lapsed"` | enum: lapsed, carry_forward, encash | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isDirty` | Boolean | No | `false` | — | — |
| `isFinalised` | Boolean | No | `false` | — | — |
| `isOpeningImported` | Boolean | No | `false` | — | — |
| `isSettled` | Boolean | No | `false` | — | — |
| `lapsedMinutes` | Number | No | `0` | — | — |
| `leaveType` | ObjectId | Yes | — | ref: `LeaveType` | — |
| `openingMinutes` | Number | No | `0` | — | — |
| `overrideReason` | String | No | `""` | — | — |
| `pending` | Number | No | `0` | — | — |
| `pendingMinutes` | Number | No | `0` | — | — |
| `policyYear` | ObjectId | No | `null` | ref: `LeavePolicyYear` | — |
| `settledAt` | Date | No | `null` | — | — |
| `settlementMinutes` | Number | No | `0` | — | — |
| `takenMinutes` | Number | No | `0` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `used` | Number | No | `0` | — | — |
| `year` | Number | Yes | — | — | — |

**Indexes (8)**:
- `{"employee":1}`
- `{"leaveType":1}`
- `{"policyYear":1}`
- `{"year":1}`
- `{"isFinalised":1}`
- `{"isOpeningImported":1}`
- `{"isDemo":1}`
- `{"employee":1,"leaveType":1,"year":1}` (unique)

## LeaveLedger (`leaveledgers`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `date` | Date | No | `fn()` | — | — |
| `days` | Number | No | `0` | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `leaveType` | ObjectId | Yes | — | ref: `LeaveType` | — |
| `memo` | String | No | `""` | — | — |
| `minutes` | Number | Yes | — | — | — |
| `notes` | String | No | `""` | — | — |
| `policyYear` | ObjectId | Yes | — | ref: `LeavePolicyYear` | — |
| `referenceId` | ObjectId | No | `null` | — | — |
| `referenceModel` | String | No | `""` | — | — |
| `transactionType` | String | Yes | — | enum: opening, entitlement, monthly_accrual, taken, pending_hold, pending_release, carried_in, encashed, lapsed, carried_forward, adjustment, override, import | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (8)**:
- `{"employee":1}`
- `{"leaveType":1}`
- `{"policyYear":1}`
- `{"date":1}`
- `{"transactionType":1}`
- `{"memo":1}`
- `{"isDemo":1}`
- `{"employee":1,"leaveType":1,"policyYear":1,"date":-1}`

## LeavePolicyYear (`leavepolicyyears`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `code` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `endDate` | Date | Yes | — | — | — |
| `entitlementRounding` | String | No | `"none"` | enum: none, nearest_half, round_down_half | — |
| `entitlementStart` | String | No | `"joining"` | enum: joining, confirmation | — |
| `finalisedAt` | Date | No | `null` | — | — |
| `finalisedBy` | ObjectId | No | `null` | ref: `User` | — |
| `hoursPerDay` | Number | No | `7.75` | — | — |
| `isCurrent` | Boolean | No | `false` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `minutesPerDay` | Number | No | `465` | — | — |
| `name` | String | Yes | `"Policy Year 2026"` | — | — |
| `proRataCalculation` | String | No | `"months"` | enum: months, days | — |
| `proRataJoiners` | Boolean | No | `true` | — | — |
| `proRataLeavers` | Boolean | No | `true` | — | — |
| `reopenedAt` | Date | No | `null` | — | — |
| `reopenedBy` | ObjectId | No | `null` | ref: `User` | — |
| `reopenReason` | String | No | `""` | — | — |
| `startDate` | Date | Yes | — | — | — |
| `status` | String | No | `"open"` | enum: open, closed, finalised | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (5)**:
- `{"code":1}` (unique)
- `{"status":1}`
- `{"isCurrent":1}`
- `{"isDemo":1}`
- `{"status":1,"isCurrent":1}`

## LeaveRequest (`leaverequests`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `appliedBy` | ObjectId | No | `null` | ref: `User` | — |
| `approvalRequest` | ObjectId | No | — | ref: `ApprovalRequest` | — |
| `createdAt` | Date | No | — | — | — |
| `days` | Number | Yes | — | — | — |
| `document.publicId` | String | No | `""` | — | — |
| `document.url` | String | No | `""` | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `fromDate` | Date | Yes | — | — | — |
| `hrAction` | String | No | `"none"` | enum: none, converted_to_approved, converted_to_lwp, kept_unauthorized | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isEmergency` | Boolean | No | `false` | — | — |
| `isException` | Boolean | No | `false` | — | — |
| `isHalfDay` | Boolean | No | `false` | — | — |
| `isUnauthorized` | Boolean | No | `false` | — | — |
| `leaveType` | ObjectId | Yes | — | ref: `LeaveType` | — |
| `minutes` | Number | No | `465` | — | — |
| `proofDeadline` | Date | No | `null` | — | — |
| `proofStatus` | String | No | `"none"` | enum: none, proof_pending, submitted, verified | — |
| `reason` | String | Yes | — | — | — |
| `status` | String | No | `"pending"` | enum: pending, approved, rejected, cancelled, unauthorized | — |
| `toDate` | Date | Yes | — | — | — |
| `unauthorizedReason` | String | No | `""` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (5)**:
- `{"employee":1}`
- `{"status":1}`
- `{"isUnauthorized":1}`
- `{"isDemo":1}`
- `{"employee":1,"fromDate":1,"toDate":1}`

## LeaveType (`leavetypes`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `accrualMode` | String | No | `"monthly"` | enum: monthly, upfront | — |
| `allowHalfDay` | Boolean | No | `true` | — | — |
| `carryForward` | Boolean | No | `false` | — | — |
| `code` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `encashable` | Boolean | No | `false` | — | — |
| `forwardPercent` | Number | No | `100` | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `isDisabled` | Boolean | No | `false` | — | — |
| `isRuleBookStandard` | Boolean | No | `true` | — | — |
| `maxCarry` | Number | No | `0` | — | — |
| `maxCarryMinutes` | Number | No | `0` | — | — |
| `name` | String | Yes | — | — | — |
| `paid` | Boolean | No | `true` | — | — |
| `requiresDocument` | Boolean | No | `false` | — | — |
| `unverifiedNote` | String | No | `""` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `yearlyQuota` | Number | Yes | `0` | — | — |
| `yearlyQuotaMinutes` | Number | No | `0` | — | — |

**Indexes (1)**:
- `{"code":1}` (unique)

## LetterCounter (`lettercounters`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `category` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `sequence` | Number | No | `0` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `year` | Number | Yes | — | — | — |

**Indexes (3)**:
- `{"category":1}`
- `{"year":1}`
- `{"category":1,"year":1}` (unique)

## LetterTemplate (`lettertemplates`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `body` | String | Yes | — | — | — |
| `category` | String | Yes | — | enum: offer, appointment, confirmation, probation_extension, promotion, increment, transfer, warning, experience, relieving, salary_certificate, address_proof, employment_verification, NOC, internship_certificate, custom | — |
| `code` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `footerOptions.customFooterHtml` | String | No | `""` | — | — |
| `footerOptions.showConfidentialityNotice` | Boolean | No | `true` | — | — |
| `footerOptions.showPageNumbers` | Boolean | No | `true` | — | — |
| `headerOptions.customHeaderHtml` | String | No | `""` | — | — |
| `headerOptions.showCompanyHeader` | Boolean | No | `true` | — | sensitive |
| `headerOptions.showLogo` | Boolean | No | `true` | — | — |
| `isReviewed` | Boolean | No | `false` | — | — |
| `isSample` | Boolean | No | `false` | — | — |
| `name` | String | Yes | — | — | — |
| `pageSize` | String | No | `"A4"` | enum: A4, Letter | — |
| `requiresApproval` | Boolean | No | `true` | — | — |
| `reviewedAt` | Date | No | `null` | — | — |
| `reviewedBy` | ObjectId | No | `null` | ref: `User` | — |
| `signatory.designation` | String | No | `"Managing Director"` | — | — |
| `signatory.name` | String | No | `"Aparna Tripathy"` | — | — |
| `signatory.signatureImageUrl` | String | No | `""` | — | — |
| `status` | String | No | `"active"` | enum: draft, active, archived | — |
| `updatedAt` | Date | No | — | — | — |
| `version` | Number | No | `1` | — | — |

**Indexes (3)**:
- `{"code":1}` (unique)
- `{"category":1}`
- `{"status":1}`

## LibraryDocument (`librarydocuments`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `allowedDepartments` | Array | No | `fn()` | — | — |
| `allowedRoles` | Array | No | `fn()` | — | — |
| `category` | String | No | `"other"` | enum: policy, form, template, handbook, other | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `currentVersion` | Number | No | `1` | — | — |
| `description` | String | No | `""` | — | — |
| `folder` | ObjectId | No | `null` | ref: `LibraryFolder` | — |
| `isArchived` | Boolean | No | `false` | — | — |
| `isFormOrTemplate` | Boolean | No | `false` | — | — |
| `title` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |
| `versions` | Array | No | `fn()` | — | — |

**Indexes (5)**:
- `{"folder":1}`
- `{"category":1}`
- `{"isFormOrTemplate":1}`
- `{"isArchived":1}`
- `{"title":"text","description":"text","category":"text"}`

## LibraryFolder (`libraryfolders`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `allowedDepartments` | Array | No | `fn()` | — | — |
| `allowedRoles` | Array | No | `fn()` | — | — |
| `category` | String | No | `"other"` | enum: policy, form, template, handbook, other | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `isArchived` | Boolean | No | `false` | — | — |
| `name` | String | Yes | — | — | — |
| `parent` | ObjectId | No | `null` | ref: `LibraryFolder` | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"parent":1}`
- `{"category":1}`

## MaintenanceRecord (`maintenancerecords`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `asset` | ObjectId | Yes | — | ref: `Asset` | — |
| `attachments` | Array | No | `fn()` | — | — |
| `completedAt` | Date | No | — | — | — |
| `cost` | Number | No | `0` | — | — |
| `createdAt` | Date | No | — | — | — |
| `issue` | String | Yes | — | — | — |
| `notes` | String | No | `""` | — | — |
| `reportedBy` | ObjectId | Yes | — | ref: `Employee` | — |
| `startedAt` | Date | No | `fn()` | — | — |
| `status` | String | No | `"open"` | enum: open, in_progress, completed | — |
| `type` | String | No | `"repair"` | enum: repair, service, upgrade, inspection | — |
| `updatedAt` | Date | No | — | — | — |
| `vendor` | String | No | `""` | — | — |

**Indexes (2)**:
- `{"asset":1}`
- `{"status":1}`

## ManagerHierarchy (`managerhierarchies`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `allReports` | Array | No | `fn()` | — | — |
| `ancestors` | Array | No | `fn()` | — | — |
| `computedAt` | Date | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `directReports` | Array | No | `fn()` | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `indirectReports` | Array | No | `fn()` | — | — |
| `isProtectedSubject` | Boolean | No | `false` | — | — |
| `reportingManager` | ObjectId | No | `null` | ref: `Employee` | — |
| `roleKey` | String | No | `"employee"` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (6)**:
- `{"employee":1}` (unique)
- `{"reportingManager":1}`
- `{"roleKey":1}`
- `{"isProtectedSubject":1}`
- `{"directReports":1}`
- `{"allReports":1}`

## Meeting (`meetings`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `actionItems` | Array | No | `fn()` | — | — |
| `agenda` | String | No | `""` | — | — |
| `attachments` | Array | No | `fn()` | — | — |
| `attendees` | Array | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `endAt` | Date | Yes | — | — | — |
| `externalInviteEnabled` | Boolean | No | `false` | — | — |
| `guests` | Array | No | `fn()` | — | — |
| `locationType` | String | No | `"online"` | enum: room, online, hybrid | — |
| `meetingLink` | String | No | `""` | — | — |
| `minutes` | String | No | `""` | — | — |
| `organiser` | ObjectId | Yes | — | ref: `Employee` | — |
| `organiserUser` | ObjectId | Yes | — | ref: `User` | — |
| `project` | ObjectId | No | `null` | ref: `Project` | — |
| `recurrence.count` | Number | No | `1` | — | — |
| `recurrence.frequency` | String | No | `"none"` | enum: none, daily, weekly, monthly | — |
| `recurrence.interval` | Number | No | `1` | — | — |
| `recurrence.seriesId` | String | No | `null` | — | — |
| `recurrence.until` | Date | No | `null` | — | — |
| `reminderDispatchedAt` | Date | No | `null` | — | — |
| `reminderMinutesBefore` | Number | No | `15` | — | — |
| `room` | ObjectId | No | `null` | ref: `MeetingRoom` | — |
| `roomApprovalRequest` | ObjectId | No | `null` | ref: `ApprovalRequest` | — |
| `roomBookingStatus` | String | No | `"none"` | enum: none, confirmed, pending_approval, rejected | — |
| `startAt` | Date | Yes | — | — | — |
| `status` | String | No | `"scheduled"` | enum: scheduled, cancelled, completed | — |
| `title` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (10)**:
- `{"organiser":1}`
- `{"startAt":1}`
- `{"endAt":1}`
- `{"recurrence.seriesId":1}`
- `{"room":1}`
- `{"project":1}`
- `{"status":1}`
- `{"startAt":1,"endAt":1,"status":1}`
- `{"room":1,"startAt":1,"endAt":1,"status":1}`
- `{"attendees.employee":1,"startAt":1}`

## MeetingRoom (`meetingrooms`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `amenities` | Array | No | `fn()` | — | — |
| `approverEmployee` | ObjectId | No | `null` | ref: `Employee` | — |
| `capacity` | Number | Yes | `6` | — | — |
| `code` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `isActive` | Boolean | No | `true` | — | — |
| `location` | String | No | `"Studio Floor"` | — | — |
| `name` | String | Yes | — | — | — |
| `requiresApproval` | Boolean | No | `false` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (3)**:
- `{"name":1}` (unique)
- `{"code":1}` (unique)
- `{"isActive":1}`

## MenuConfig (`menuconfigs`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `allowedModuleKeys` | Array | Yes | `fn()` | — | — |
| `allowedSubmenuKeys` | Map | No | `{}` | — | — |
| `allowedSubmenuKeys.$*` | Array | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `label` | String | Yes | — | — | — |
| `roleKey` | String | Yes | — | — | — |
| `topTabs` | Array | No | `fn()` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `updatedBy` | ObjectId | No | `null` | ref: `User` | — |

**Indexes (1)**:
- `{"roleKey":1}` (unique)

## MoodCheckin (`moodcheckins`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `date` | Date | Yes | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `mood` | String | Yes | — | enum: Happy, Good, Cool, Confused, Sad, Afraid, Angry, Frustrated | — |
| `note` | String | No | `""` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (3)**:
- `{"employee":1}`
- `{"date":1}`
- `{"employee":1,"date":1}` (unique)

## Notification (`notifications`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `isRead` | Boolean | No | `false` | — | — |
| `link` | String | No | `""` | — | — |
| `message` | String | Yes | — | — | — |
| `title` | String | Yes | — | — | — |
| `type` | String | No | `"system"` | enum: approval, attendance, leave, announcement, ticket, meeting, policy, crm, system | — |
| `updatedAt` | Date | No | — | — | — |
| `user` | ObjectId | Yes | — | ref: `User` | — |

**Indexes (3)**:
- `{"user":1}`
- `{"isRead":1}`
- `{"user":1,"isRead":1,"createdAt":-1}`

## NotificationPreference (`notificationpreferences`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `categories.approvals` | Boolean | No | `true` | — | — |
| `categories.crm` | Boolean | No | `true` | — | — |
| `categories.delegation` | Boolean | No | `true` | — | — |
| `categories.hr_neutral` | Boolean | No | `true` | — | — |
| `categories.issues` | Boolean | No | `true` | — | — |
| `categories.leave_attendance` | Boolean | No | `true` | — | — |
| `categories.meetings` | Boolean | No | `true` | — | — |
| `categories.releases` | Boolean | No | `true` | — | — |
| `categories.security` | Boolean | No | `true` | — | — |
| `categories.support` | Boolean | No | `true` | — | — |
| `categories.tasks` | Boolean | No | `true` | — | — |
| `categories.utilities` | Boolean | No | `true` | — | — |
| `createdAt` | Date | No | — | — | — |
| `dnd.enabled` | Boolean | No | `false` | — | — |
| `dnd.endHour` | Number | No | `8` | — | — |
| `dnd.startHour` | Number | No | `22` | — | — |
| `mutedUntil` | Date | No | `null` | — | — |
| `pushDevices` | Array | No | `fn()` | — | — |
| `pushEnabled` | Boolean | No | `false` | — | — |
| `soundEnabled` | Boolean | No | `true` | — | — |
| `soundHigh` | Boolean | No | `true` | — | — |
| `soundNormal` | Boolean | No | `true` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `user` | ObjectId | Yes | — | ref: `User` | — |
| `volume` | Number | No | `0.7` | — | — |

**Indexes (1)**:
- `{"user":1}` (unique)

## OneOnOne (`oneonones`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `actionItems` | Array | No | `fn()` | — | — |
| `agenda` | String | No | `""` | — | — |
| `createdAt` | Date | No | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `manager` | ObjectId | Yes | — | ref: `Employee` | — |
| `meetingDate` | Date | Yes | — | — | — |
| `nextMeetingDate` | Date | No | `null` | — | — |
| `privateNotesEmployee` | String | No | `""` | — | — |
| `privateNotesManager` | String | No | `""` | — | — |
| `sharedNotes` | String | No | `""` | — | — |
| `status` | String | No | `"scheduled"` | enum: scheduled, completed, cancelled | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (4)**:
- `{"employee":1}`
- `{"manager":1}`
- `{"meetingDate":1}`
- `{"status":1}`

## PartialDayRequest (`partialdayrequests`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `appliedBy` | ObjectId | No | `null` | ref: `User` | — |
| `approvalRequest` | ObjectId | No | — | ref: `ApprovalRequest` | — |
| `createdAt` | Date | No | — | — | — |
| `date` | Date | Yes | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `minutes` | Number | Yes | — | — | — |
| `reason` | String | Yes | — | — | — |
| `status` | String | No | `"pending"` | enum: pending, approved, rejected, cancelled | — |
| `type` | String | Yes | — | enum: late_coming, early_leaving, short_leave | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (4)**:
- `{"employee":1}`
- `{"status":1}`
- `{"isDemo":1}`
- `{"employee":1,"date":1,"status":1}`

## PasswordResetToken (`passwordresettokens`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `email` | String | Yes | — | — | — |
| `expiresAt` | Date | Yes | — | — | — |
| `maxOtpAttempts` | Number | No | `5` | — | — |
| `otpAttempts` | Number | No | `0` | — | — |
| `otpHash` | String | Yes | — | — | — |
| `requestedIp` | String | No | `""` | — | — |
| `tokenHash` | String | Yes | — | — | sensitive |
| `updatedAt` | Date | No | — | — | — |
| `usedAt` | Date | No | `null` | — | — |
| `user` | ObjectId | Yes | — | ref: `User` | — |

**Indexes (4)**:
- `{"user":1}`
- `{"email":1}`
- `{"tokenHash":1}`
- `{"expiresAt":1}` (TTL: 0s)

## PayrollRun (`payrollruns`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `approvedAt` | Date | No | `null` | — | — |
| `approvedBy` | ObjectId | No | `null` | ref: `User` | — |
| `breakdown.allowancesPaise` | Number | No | `0` | — | — |
| `breakdown.basicPaise` | Number | No | `0` | — | — |
| `breakdown.bonusPaise` | Number | No | `0` | — | — |
| `breakdown.esiPaise` | Number | No | `0` | — | — |
| `breakdown.hraPaise` | Number | No | `0` | — | — |
| `breakdown.pfPaise` | Number | No | `0` | — | — |
| `breakdown.ptPaise` | Number | No | `0` | — | — |
| `breakdown.tdsPaise` | Number | No | `0` | — | — |
| `breakdown.unpaidDeductionPaise` | Number | No | `0` | — | — |
| `createdAt` | Date | No | — | — | — |
| `deductionsPaise` | Number | Yes | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `generatedBy` | ObjectId | No | `null` | ref: `User` | — |
| `grossPaise` | Number | Yes | — | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `month` | Number | Yes | — | — | — |
| `netPaise` | Number | Yes | — | — | — |
| `payableDays` | Number | Yes | — | — | — |
| `status` | String | No | `"draft"` | enum: draft, approved, paid | — |
| `totalDays` | Number | Yes | — | — | — |
| `unpaidLeaveDays` | Number | No | `0` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `year` | Number | Yes | — | — | — |

**Indexes (4)**:
- `{"employee":1}`
- `{"status":1}`
- `{"isDemo":1}`
- `{"employee":1,"month":1,"year":1}` (unique)

## PeerFeedback (`peerfeedbacks`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `cycle` | ObjectId | Yes | — | ref: `ReviewCycle` | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `isAnonymous` | Boolean | No | `true` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `peer` | ObjectId | Yes | — | ref: `Employee` | — |
| `responses` | Array | No | `fn()` | — | — |
| `review` | ObjectId | Yes | — | ref: `PerformanceReview` | — |
| `status` | String | No | `"nominated"` | enum: nominated, approved_by_manager, rejected_by_manager, submitted, declined | — |
| `submittedAt` | Date | No | `null` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (5)**:
- `{"review":1}`
- `{"cycle":1}`
- `{"employee":1}`
- `{"status":1}`
- `{"review":1,"peer":1}` (unique)

## PerformanceFeedback (`performancefeedbacks`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `fromEmployee` | ObjectId | Yes | — | ref: `Employee` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isReported` | Boolean | No | `false` | — | — |
| `message` | String | Yes | — | — | — |
| `reportedBy` | ObjectId | No | `null` | ref: `User` | — |
| `reportReason` | String | No | `""` | — | — |
| `toEmployee` | ObjectId | Yes | — | ref: `Employee` | — |
| `type` | String | No | `"praise"` | enum: praise, constructive | — |
| `updatedAt` | Date | No | — | — | — |
| `valueTags` | Array | No | `fn()` | — | — |
| `visibility` | String | No | `"public"` | enum: public, private, manager_only | — |

**Indexes (4)**:
- `{"fromEmployee":1}`
- `{"toEmployee":1}`
- `{"type":1}`
- `{"visibility":1}`

## PerformanceReview (`performancereviews`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `calibration.calibratedAt` | Date | No | `null` | — | — |
| `calibration.calibratedBy` | ObjectId | No | `null` | ref: `User` | — |
| `calibration.calibratedRating` | Number | No | `null` | — | — |
| `calibration.calibrationReason` | String | No | `""` | — | — |
| `calibration.previousRating` | Number | No | `null` | — | — |
| `createdAt` | Date | No | — | — | — |
| `cycle` | ObjectId | Yes | — | ref: `ReviewCycle` | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `employeeAcknowledgement.acknowledgedAt` | Date | No | `null` | — | — |
| `employeeAcknowledgement.comments` | String | No | `""` | — | — |
| `employeeAcknowledgement.isDisputed` | Boolean | No | `false` | — | — |
| `employeeAcknowledgement.meetingRequested` | Boolean | No | `false` | — | — |
| `goalsConfirmed.confirmed` | Boolean | No | `false` | — | — |
| `goalsConfirmed.confirmedAt` | Date | No | `null` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isPublished` | Boolean | No | `false` | — | — |
| `manager` | ObjectId | Yes | — | ref: `Employee` | — |
| `managerReview.areasToImprove` | String | No | `""` | — | — |
| `managerReview.developmentPlan` | String | No | `""` | — | — |
| `managerReview.finalOverallRating` | Number | No | `0` | — | — |
| `managerReview.ratingDiffReason` | String | No | `""` | — | — |
| `managerReview.recommendationNotes` | String | No | `""` | — | — |
| `managerReview.recommendedRating` | Number | No | `0` | — | — |
| `managerReview.recommendIncrement` | Boolean | No | `false` | — | — |
| `managerReview.recommendPIP` | Boolean | No | `false` | — | — |
| `managerReview.recommendPromotion` | Boolean | No | `false` | — | — |
| `managerReview.sectionResponses` | Array | No | `fn()` | — | — |
| `managerReview.strengths` | String | No | `""` | — | — |
| `managerReview.submittedAt` | Date | No | `null` | — | — |
| `postPublishRatingChanges` | Array | No | `fn()` | — | — |
| `publishedAt` | Date | No | `null` | — | — |
| `publishedBy` | ObjectId | No | `null` | ref: `User` | — |
| `selfReview.overallComment` | String | No | `""` | — | — |
| `selfReview.sectionResponses` | Array | No | `fn()` | — | — |
| `selfReview.submittedAt` | Date | No | `null` | — | — |
| `status` | String | No | `"self_review_pending"` | enum: goals_confirmed, self_review_pending, self_review_submitted, manager_review_submitted, calibration, published, acknowledged, disputed, closed | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (7)**:
- `{"cycle":1}`
- `{"employee":1}`
- `{"manager":1}`
- `{"status":1}`
- `{"isPublished":1}`
- `{"cycle":1,"employee":1}` (unique)
- `{"manager":1,"status":1}`

## PerformanceSettings (`performancesettings`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `anonymity360` | Boolean | No | `true` | — | — |
| `calibrationEnabled` | Boolean | No | `true` | — | — |
| `createdAt` | Date | No | — | — | — |
| `defaultWeightings.competencies` | Number | No | `30` | — | — |
| `defaultWeightings.goals` | Number | No | `40` | — | — |
| `defaultWeightings.values` | Number | No | `30` | — | — |
| `enable360ByDefault` | Boolean | No | `false` | — | — |
| `goalApprovalRequired` | Boolean | No | `true` | — | — |
| `minGroupSizeForCharts` | Number | No | `3` | — | — |
| `minResponses360` | Number | No | `2` | — | — |
| `noticeText` | String | No | `"Review rating scales, weightings and consequences must follow the company's HR policy; confirm with HR."` | — | — |
| `policyConfirmed` | Boolean | No | `false` | — | — |
| `policyConfirmedAt` | Date | No | `null` | — | — |
| `policyConfirmedBy` | ObjectId | No | `null` | ref: `User` | — |
| `probationReviewLeadDays` | Number | No | `15` | — | — |
| `ratingScaleLabels` | Array | No | `fn()` | — | — |
| `resultsVisibility` | String | No | `"after_publish_only"` | enum: after_publish_only, immediate | — |
| `retentionYears` | Number | No | `3` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (0)**:
- _None beyond default `_id` (⚠ consider indexing common query fields)_

## Project (`projects`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `attachments` | Array | No | `fn()` | — | — |
| `budget.amount` | Number | No | `0` | — | — |
| `budget.currency` | String | No | `"INR"` | — | — |
| `budget.estimatedHours` | Number | No | `0` | — | — |
| `category` | String | No | `"Development"` | — | — |
| `client` | ObjectId | Yes | — | ref: `Client` | — |
| `company` | String | No | `"Illusory Design Studios Pvt. Ltd."` | — | sensitive |
| `completedAt` | Date | No | — | — | — |
| `costToDate` | Number | No | `0` | — | — |
| `createdAt` | Date | No | — | — | — |
| `description` | String | No | — | — | — |
| `dueDate` | Date | No | — | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `loggedHours` | Number | No | `0` | — | — |
| `members` | Array | No | `fn()` | — | — |
| `milestones` | Array | No | `fn()` | — | — |
| `mode` | String | No | `"free"` | enum: free, strict | — |
| `name` | String | Yes | — | — | — |
| `priority` | String | No | `"medium"` | enum: low, medium, high, urgent | — |
| `progressPercent` | Number | No | `0` | — | — |
| `projectCode` | String | No | — | — | — |
| `projectManager` | ObjectId | Yes | — | ref: `Employee` | — |
| `projectSeries` | String | No | — | — | — |
| `requirements` | String | No | `""` | — | — |
| `startDate` | Date | No | — | — | — |
| `status` | String | No | `"planning"` | enum: planning, active, on_hold, completed, cancelled | — |
| `tags` | Array | No | `fn()` | — | — |
| `type` | String | No | `"website"` | enum: website, branding, app, social_media, marketing, video, other | — |
| `updatedAt` | Date | No | — | — | — |
| `workflow` | ObjectId | No | `null` | ref: `ProjectWorkflow` | — |

**Indexes (11)**:
- `{"projectCode":1}` (unique)
- `{"client":1}`
- `{"category":1}`
- `{"isDemo":1}`
- `{"status":1}`
- `{"priority":1}`
- `{"dueDate":1}`
- `{"projectManager":1}`
- `{"isDeleted":1}`
- `{"name":"text","description":"text","tags":"text"}`
- `{"members.employee":1}`

## ProjectConfig (`projectconfigs`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `companies` | Array | No | `fn()` | — | sensitive |
| `createdAt` | Date | No | — | — | — |
| `isSample` | Boolean | No | `true` | — | — |
| `issueSeverities` | Array | No | `fn()` | — | — |
| `issueTypes` | Array | No | `fn()` | — | — |
| `key` | String | No | `"default"` | — | — |
| `labels` | Array | No | `fn()` | — | — |
| `priorities` | Array | No | `fn()` | — | — |
| `projectCategories` | Array | No | `fn()` | — | — |
| `releasePlatforms` | Array | No | `fn()` | — | — |
| `taskTypes` | Array | No | `fn()` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (1)**:
- `{"key":1}` (unique)

## ProjectIssue (`projectissues`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `assignees` | Array | No | `fn()` | — | — |
| `attachments` | Array | No | `fn()` | — | — |
| `comments` | Array | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `description` | String | No | `""` | — | — |
| `dueDate` | Date | No | — | — | — |
| `history` | Array | No | `fn()` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `issueCode` | String | No | — | — | — |
| `issueType` | String | No | `"bug"` | enum: bug, defect, client_feedback, risk | — |
| `linkedTask` | ObjectId | No | `null` | ref: `Task` | — |
| `loggedMinutes` | Number | No | `0` | — | — |
| `owners` | Array | No | `fn()` | — | — |
| `priority` | String | No | `"medium"` | enum: low, medium, high, urgent | — |
| `project` | ObjectId | Yes | — | ref: `Project` | — |
| `reporter` | ObjectId | Yes | — | ref: `Employee` | — |
| `severity` | String | No | `"medium"` | enum: low, medium, high, critical | — |
| `startDate` | Date | No | — | — | — |
| `status` | String | No | `"open"` | enum: open, in_progress, in_review, resolved, closed, reopened | — |
| `title` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (13)**:
- `{"issueCode":1}` (unique)
- `{"project":1}`
- `{"issueType":1}`
- `{"severity":1}`
- `{"priority":1}`
- `{"status":1}`
- `{"owners":1}`
- `{"assignees":1}`
- `{"reporter":1}`
- `{"dueDate":1}`
- `{"isDemo":1}`
- `{"isDeleted":1}`
- `{"title":"text","description":"text","issueCode":"text"}`

## ProjectRelease (`projectreleases`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `addedBy` | ObjectId | Yes | — | ref: `Employee` | — |
| `addedByUser` | ObjectId | Yes | — | ref: `User` | — |
| `appliedReleaseDate` | Date | No | `fn()` | — | — |
| `approvalRequest` | ObjectId | No | `null` | ref: `ApprovalRequest` | — |
| `attachments` | Array | No | `fn()` | — | — |
| `checklist` | Array | No | `fn()` | — | — |
| `company` | String | No | `"Illusory Design Studios Pvt. Ltd."` | — | sensitive |
| `createdAt` | Date | No | — | — | — |
| `description` | String | No | `""` | — | — |
| `history` | Array | No | `fn()` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `linkedIssues` | Array | No | `fn()` | — | — |
| `linkedTasks` | Array | No | `fn()` | — | — |
| `managerActedAt` | Date | No | `null` | — | — |
| `managerActedBy` | ObjectId | No | `null` | ref: `User` | — |
| `managerNote` | String | No | `""` | — | — |
| `managerStatus` | String | No | `"pending"` | enum: pending, approved, rejected | — |
| `platform` | String | No | `"web"` | enum: web, android, ios, backend, other | — |
| `project` | ObjectId | Yes | — | ref: `Project` | — |
| `qaStatus` | String | No | `"pending"` | enum: pending, in_testing, passed, failed | — |
| `qaUpdatedAt` | Date | No | `null` | — | — |
| `qaUpdatedBy` | ObjectId | No | `null` | ref: `User` | — |
| `releaseNotes` | String | No | `""` | — | — |
| `releaseStatus` | String | No | `"planned"` | enum: planned, ready, released, rolled_back, cancelled | — |
| `releaseType` | String | No | `"minor"` | enum: major, minor, patch, hotfix | — |
| `updatedAt` | Date | No | — | — | — |
| `version` | String | Yes | — | — | — |

**Indexes (10)**:
- `{"project":1}`
- `{"platform":1}`
- `{"appliedReleaseDate":1}`
- `{"addedBy":1}`
- `{"qaStatus":1}`
- `{"managerStatus":1}`
- `{"releaseStatus":1}`
- `{"isDemo":1}`
- `{"isDeleted":1}`
- `{"project":1,"platform":1,"version":1}` (unique, partial)

## ProjectWorkflow (`projectworkflows`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `category` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | — | ref: `User` | — |
| `isActive` | Boolean | No | `true` | — | — |
| `isDefaultForCategory` | Boolean | No | `false` | — | — |
| `isSample` | Boolean | No | `false` | — | — |
| `key` | String | Yes | — | — | — |
| `name` | String | Yes | — | — | — |
| `statuses` | Array | No | `fn()` | — | — |
| `transitions` | Array | No | `fn()` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (1)**:
- `{"key":1}` (unique)

## QuickLink (`quicklinks`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `allowedRoles` | Array | No | `fn()` | — | — |
| `category` | String | No | `"Tools"` | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `description` | String | No | `""` | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `order` | Number | No | `0` | — | — |
| `title` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |
| `url` | String | Yes | — | — | — |

**Indexes (1)**:
- `{"isActive":1}`

## RemoteWorkRequest (`remoteworkrequests`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `appliedBy` | ObjectId | No | `null` | ref: `User` | — |
| `approvalRequest` | ObjectId | No | — | ref: `ApprovalRequest` | — |
| `contactPhone` | String | No | `""` | — | — |
| `createdAt` | Date | No | — | — | — |
| `days` | Number | Yes | `1` | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `fromDate` | Date | Yes | — | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `reason` | String | Yes | — | — | — |
| `status` | String | No | `"pending"` | enum: pending, approved, rejected, cancelled | — |
| `toDate` | Date | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (4)**:
- `{"employee":1}`
- `{"status":1}`
- `{"isDemo":1}`
- `{"employee":1,"fromDate":1,"toDate":1}`

## ReviewCycle (`reviewcycles`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `anonymous360` | Boolean | No | `true` | — | — |
| `autoDraftProbation` | Boolean | No | `true` | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | Yes | — | ref: `User` | — |
| `enable360` | Boolean | No | `false` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `minPeerResponses` | Number | No | `2` | — | — |
| `name` | String | Yes | — | — | — |
| `participantDepartments` | Array | No | `fn()` | — | sensitive |
| `participantEmployees` | Array | No | `fn()` | — | sensitive |
| `participantsScope` | String | No | `"all"` | enum: all, department, selected, probation_ending | sensitive |
| `periodEnd` | Date | Yes | — | — | — |
| `periodStart` | Date | Yes | — | — | — |
| `probationDaysLead` | Number | No | `15` | — | — |
| `status` | String | No | `"draft"` | enum: draft, active, in_review, calibration, published, closed | — |
| `template` | ObjectId | Yes | — | ref: `ReviewTemplate` | — |
| `templateSnapshot` | Mixed | No | `null` | — | ⚠ Mixed (unvalidated) |
| `timeline.calibrationDeadline` | Date | No | `null` | — | — |
| `timeline.goalSettingDeadline` | Date | No | `null` | — | — |
| `timeline.managerReviewDeadline` | Date | No | `null` | — | — |
| `timeline.publishDate` | Date | No | `null` | — | — |
| `timeline.selfReviewDeadline` | Date | No | `null` | — | — |
| `type` | String | Yes | — | enum: monthly, quarterly, half_yearly, annual, probation, custom | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (3)**:
- `{"type":1}`
- `{"status":1}`
- `{"status":1,"periodStart":1}`
- ⚠ **Unvalidated Mixed fields**: `templateSnapshot`

## ReviewTemplate (`reviewtemplates`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `code` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isSample` | Boolean | No | `false` | — | — |
| `name` | String | Yes | — | — | — |
| `ratingScale.labels` | Array | No | `fn()` | — | — |
| `ratingScale.max` | Number | No | `5` | — | — |
| `ratingScale.min` | Number | No | `1` | — | — |
| `ratingScale.requireCommentOnExtreme` | Boolean | No | `true` | — | — |
| `sections` | Array | No | `fn()` | — | — |
| `status` | String | No | `"active"` | enum: draft, active, archived | — |
| `type` | String | No | `"annual"` | enum: annual, probation, quarterly, half_yearly, custom | — |
| `unverified` | Boolean | No | `true` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `version` | Number | No | `1` | — | — |
| `weightings` | Mixed | No | `{"goals":40,"competencies":30,"values":30}` | — | ⚠ Mixed (unvalidated) |

**Indexes (3)**:
- `{"code":1}` (unique)
- `{"type":1}`
- `{"status":1}`
- ⚠ **Unvalidated Mixed fields**: `weightings`

## Role (`roles`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `description` | String | No | `""` | — | — |
| `isSystem` | Boolean | No | `false` | — | — |
| `key` | String | Yes | — | — | — |
| `name` | String | Yes | — | — | — |
| `permissions` | Array | No | `fn()` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (1)**:
- `{"key":1}` (unique)

## RosterChangeHistory (`rosterchangehistories`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `affectedPastDate` | Boolean | No | `false` | — | — |
| `appliedAt` | Date | No | `fn()` | — | — |
| `changedBy` | ObjectId | Yes | — | ref: `User` | — |
| `changeType` | String | Yes | — | enum: assign, update, remove | — |
| `createdAt` | Date | No | — | — | — |
| `date` | String | Yes | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `newShift` | ObjectId | No | `null` | ref: `Shift` | — |
| `oldShift` | ObjectId | No | `null` | ref: `Shift` | — |
| `reason` | String | No | `""` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (3)**:
- `{"employee":1}`
- `{"date":1}`
- `{"employee":1,"date":1,"createdAt":-1}`

## SafetyInfo (`safetyinfos`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `adminEditHistory` | Array | No | `fn()` | — | — |
| `consent.accepted` | Boolean | No | `false` | — | — |
| `consent.acceptedAt` | Date | No | `null` | — | — |
| `consent.version` | String | No | `"v1.0"` | — | — |
| `consent.withdrawnAt` | Date | No | `null` | — | — |
| `createdAt` | Date | No | — | — | — |
| `emergencyCard.enabled` | Boolean | No | `false` | — | — |
| `emergencyCard.sharedFields` | Array | No | `fn()` | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `encryptedFields.accessibilityNeeds` | String | No | `null` | — | — |
| `encryptedFields.allergies` | String | No | `null` | — | — |
| `encryptedFields.bloodGroupNotes` | String | No | `null` | — | — |
| `encryptedFields.doctorName` | String | No | `null` | — | — |
| `encryptedFields.doctorPhone` | String | No | `null` | — | — |
| `encryptedFields.freeNotes` | String | No | `null` | — | — |
| `encryptedFields.healthInsuranceDetails` | String | No | `null` | — | — |
| `encryptedFields.homeSafetyNotes` | String | No | `null` | — | — |
| `encryptedFields.medicalConditions` | String | No | `null` | — | — |
| `encryptedFields.regularMedication` | String | No | `null` | — | — |
| `encryptedFields.secondEmergencyContact` | String | No | `null` | — | — |
| `encryptedFields.trustedPersonToCall` | String | No | `null` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (1)**:
- `{"employee":1}` (unique)

## SalaryStructure (`salarystructures`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `allowancesPaise` | Number | No | `0` | — | — |
| `basicPaise` | Number | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `esiPercent` | Number | No | `0.75` | — | — |
| `hraPaise` | Number | No | `0` | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `name` | String | Yes | — | — | — |
| `pfPercent` | Number | No | `12` | — | — |
| `ptPaise` | Number | No | `20000` | — | — |
| `tdsPaise` | Number | No | `0` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"name":1}` (unique)
- `{"isDemo":1}`

## Session (`sessions`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `browser` | String | No | `""` | — | — |
| `createdAt` | Date | No | — | — | — |
| `deviceLabel` | String | No | `"Desktop Browser"` | — | — |
| `endedAt` | Date | No | `null` | — | — |
| `endReason` | String | No | `null` | enum: logout, inactivity_expiry, idle_timeout, revoked_by_user, revoked_by_admin, password_change, deactivated, token_reuse,  | — |
| `expiresAt` | Date | Yes | — | — | — |
| `familyId` | String | Yes | — | — | — |
| `ip` | String | No | `""` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `lastActiveAt` | Date | No | `fn()` | — | — |
| `lastUsedAt` | Date | No | `fn()` | — | — |
| `loginAt` | Date | No | `fn()` | — | — |
| `os` | String | No | `""` | — | — |
| `reauthExpiresAt` | Date | No | `null` | — | — |
| `refreshTokenHash` | String | Yes | — | — | sensitive |
| `replacedBy` | ObjectId | No | `null` | ref: `Session` | — |
| `revokedAt` | Date | No | `null` | — | — |
| `revokedReason` | String | No | `null` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `user` | ObjectId | Yes | — | ref: `User` | — |
| `userAgent` | String | No | `""` | — | — |

**Indexes (6)**:
- `{"user":1}`
- `{"refreshTokenHash":1}`
- `{"familyId":1}`
- `{"loginAt":1}`
- `{"expiresAt":1}`
- `{"user":1,"expiresAt":1,"revokedAt":1}`

## SettlementAudit (`settlementaudits`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `action` | String | Yes | — | enum: draft_save, override, settle_save, finalise, reopen, import, recalculate | — |
| `after` | Mixed | No | `fn()` | — | ⚠ Mixed (unvalidated) |
| `before` | Mixed | No | `fn()` | — | ⚠ Mixed (unvalidated) |
| `changedBy` | ObjectId | Yes | — | ref: `User` | — |
| `createdAt` | Date | No | — | — | — |
| `employee` | ObjectId | No | `null` | ref: `Employee` | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `leaveType` | ObjectId | No | `null` | ref: `LeaveType` | — |
| `policyYear` | ObjectId | Yes | — | ref: `LeavePolicyYear` | — |
| `reason` | String | No | `""` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (6)**:
- `{"policyYear":1}`
- `{"employee":1}`
- `{"leaveType":1}`
- `{"action":1}`
- `{"isDemo":1}`
- `{"employee":1,"policyYear":1,"createdAt":-1}`
- ⚠ **Unvalidated Mixed fields**: `after`, `before`

## Shift (`shifts`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `endTime` | String | Yes | `"18:45"` | — | — |
| `fullDayHours` | Number | No | `7.75` | — | — |
| `graceMinutes` | Number | No | `15` | — | — |
| `halfDayHours` | Number | No | `4` | — | — |
| `isDefault` | Boolean | No | `false` | — | — |
| `name` | String | Yes | — | — | — |
| `startTime` | String | Yes | `"10:00"` | — | — |
| `unpaidBreakMinutes` | Number | No | `60` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `workingDays` | Array | No | `fn()` | — | — |
| `workingMinutes` | Number | No | `465` | — | — |

**Indexes (0)**:
- _None beyond default `_id` (⚠ consider indexing common query fields)_

## ShiftAssignment (`shiftassignments`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `endDate` | Date | No | `null` | — | — |
| `remarks` | String | No | `""` | — | — |
| `shift` | ObjectId | Yes | — | ref: `Shift` | — |
| `startDate` | Date | Yes | — | — | — |
| `type` | String | No | `"default"` | enum: default, special, deleted | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (5)**:
- `{"employee":1}`
- `{"startDate":1}`
- `{"endDate":1}`
- `{"type":1}`
- `{"employee":1,"startDate":1,"endDate":1,"type":1}`

## SoftwareLicense (`softwarelicenses`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `assignedTo` | Array | No | `fn()` | — | — |
| `billingCycle` | String | No | `"yearly"` | enum: monthly, yearly, one_time | — |
| `cost` | Number | No | `0` | — | — |
| `createdAt` | Date | No | — | — | — |
| `licenseKey` | String | No | `""` | — | — |
| `licenseType` | String | No | `"per_user"` | enum: per_user, per_device, site, subscription | — |
| `name` | String | Yes | — | — | — |
| `notes` | String | No | `""` | — | — |
| `purchaseDate` | Date | No | — | — | — |
| `renewalDate` | Date | Yes | — | — | — |
| `status` | String | No | `"active"` | enum: active, expiring, expired, cancelled | — |
| `totalSeats` | Number | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |
| `usedSeats` | Number | No | `0` | — | — |
| `vendor` | String | Yes | — | — | — |

**Indexes (2)**:
- `{"renewalDate":1}`
- `{"status":1}`

## SupportSettings (`supportsettings`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `cannedReplies` | Array | No | `fn()` | — | — |
| `categories` | Array | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `holidayAware` | Boolean | No | `true` | — | — |
| `key` | String | No | `"default"` | — | — |
| `reopenWindowDays` | Number | No | `7` | — | — |
| `slaHours.high` | Number | No | `8` | — | — |
| `slaHours.low` | Number | No | `48` | — | — |
| `slaHours.normal` | Number | No | `24` | — | — |
| `slaHours.urgent` | Number | No | `4` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `updatedBy` | ObjectId | No | `null` | ref: `User` | — |
| `useWorkingHours` | Boolean | No | `true` | — | — |
| `workEndHour` | Number | No | `18.75` | — | — |
| `workStartHour` | Number | No | `10` | — | — |

**Indexes (1)**:
- `{"key":1}` (unique)

## SupportTicket (`supporttickets`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `aboutEmployee` | ObjectId | No | `null` | ref: `Employee` | — |
| `assignee` | ObjectId | No | `null` | ref: `Employee` | — |
| `attachments` | Array | No | `fn()` | — | — |
| `category` | String | Yes | — | — | — |
| `closedAt` | Date | No | `null` | — | — |
| `createdAt` | Date | No | — | — | — |
| `description` | String | Yes | — | — | — |
| `dueAt` | Date | Yes | — | — | — |
| `escalationSentAt` | Date | No | `null` | — | — |
| `firstResponseAt` | Date | No | `null` | — | — |
| `history` | Array | No | `fn()` | — | — |
| `isConfidential` | Boolean | No | `false` | — | — |
| `isSuperAdminTicket` | Boolean | No | `false` | — | — |
| `mergedInto` | ObjectId | No | `null` | ref: `SupportTicket` | — |
| `messages` | Array | No | `fn()` | — | — |
| `priority` | String | No | `"normal"` | enum: low, normal, high, urgent | — |
| `requester` | ObjectId | Yes | — | ref: `Employee` | — |
| `requesterUser` | ObjectId | Yes | — | ref: `User` | — |
| `resolvedAt` | Date | No | `null` | — | — |
| `satisfaction.comment` | String | No | `""` | — | — |
| `satisfaction.ratedAt` | Date | No | `null` | — | — |
| `satisfaction.rating` | Number | No | `null` | — | — |
| `slaBreached` | Boolean | No | `false` | — | — |
| `status` | String | No | `"open"` | enum: open, in_progress, waiting_for_employee, resolved, closed, reopened | — |
| `subject` | String | Yes | — | — | — |
| `team` | String | No | `"hr"` | enum: hr, it_admin, super_admin | — |
| `ticketNo` | String | Yes | — | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (15)**:
- `{"ticketNo":1}` (unique)
- `{"requester":1}`
- `{"requesterUser":1}`
- `{"category":1}`
- `{"priority":1}`
- `{"status":1}`
- `{"team":1}`
- `{"assignee":1}`
- `{"dueAt":1}`
- `{"slaBreached":1}`
- `{"isConfidential":1}`
- `{"isSuperAdminTicket":1}`
- `{"requester":1,"status":1,"createdAt":-1}`
- `{"team":1,"status":1,"dueAt":1}`
- `{"isConfidential":1,"isSuperAdminTicket":1,"status":1}`

## Task (`tasks`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `assignees` | Array | No | `fn()` | — | — |
| `attachments` | Array | No | `fn()` | — | — |
| `blockedBy` | Array | No | `fn()` | — | — |
| `checklist` | Array | No | `fn()` | — | — |
| `completedAt` | Date | No | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `description` | String | No | — | — | — |
| `dueDate` | Date | No | — | — | — |
| `estimatedHours` | Number | No | `0` | — | — |
| `followers` | Array | No | `fn()` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `labels` | Array | No | `fn()` | — | — |
| `linkedIssue` | ObjectId | No | `null` | ref: `ProjectIssue` | — |
| `linkedMeeting` | ObjectId | No | `null` | ref: `Meeting` | — |
| `loggedHours` | Number | No | `0` | — | — |
| `order` | Number | No | `0` | — | — |
| `parentTask` | ObjectId | No | `null` | ref: `Task` | — |
| `priority` | String | No | `"medium"` | enum: low, medium, high, urgent | — |
| `project` | ObjectId | Yes | — | ref: `Project` | — |
| `reporter` | ObjectId | Yes | — | ref: `Employee` | — |
| `startDate` | Date | No | — | — | — |
| `status` | String | No | `"open"` | — | — |
| `taskCode` | String | No | — | — | — |
| `title` | String | Yes | — | — | — |
| `type` | String | No | `"task"` | — | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (14)**:
- `{"taskCode":1}` (unique)
- `{"project":1}`
- `{"assignees":1}`
- `{"reporter":1}`
- `{"status":1}`
- `{"priority":1}`
- `{"dueDate":1}`
- `{"parentTask":1}`
- `{"isDemo":1}`
- `{"order":1}`
- `{"isDeleted":1}`
- `{"title":"text","description":"text","labels":"text"}`
- `{"project":1,"status":1,"order":1}`
- `{"project":1,"dueDate":1}`

## TaskActivity (`taskactivities`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `action` | String | Yes | — | — | — |
| `actor` | ObjectId | Yes | — | ref: `User` | — |
| `createdAt` | Date | No | `fn()` | — | — |
| `from` | Mixed | No | — | — | ⚠ Mixed (unvalidated) |
| `task` | ObjectId | Yes | — | ref: `Task` | — |
| `to` | Mixed | No | — | — | ⚠ Mixed (unvalidated) |

**Indexes (2)**:
- `{"task":1}`
- `{"createdAt":1}`
- ⚠ **Unvalidated Mixed fields**: `from`, `to`

## TaskComment (`taskcomments`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `attachments` | Array | No | `fn()` | — | — |
| `author` | ObjectId | Yes | — | ref: `User` | — |
| `body` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `editedAt` | Date | No | — | — | — |
| `mentions` | Array | No | `fn()` | — | — |
| `task` | ObjectId | Yes | — | ref: `Task` | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"task":1}`
- `{"author":1}`

## TestScenario (`testscenarios`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `category` | String | No | `"General"` | — | — |
| `code` | String | Yes | — | — | — |
| `createdAt` | Date | No | — | — | — |
| `createdBy` | ObjectId | No | `null` | ref: `User` | — |
| `expectedBehaviour` | String | Yes | — | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `isDefault` | Boolean | No | `false` | — | — |
| `isSample` | Boolean | No | `false` | — | — |
| `name` | String | Yes | — | — | — |
| `order` | Number | No | `100` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `validationCriteria` | String | Yes | — | — | — |

**Indexes (3)**:
- `{"code":1}` (unique)
- `{"isDefault":1}`
- `{"isActive":1}`

## TimeEntry (`timeentries`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `category` | String | No | `"project_work"` | enum: project_work, meeting, review, learning, admin, internal, support, other | — |
| `createdAt` | Date | No | — | — | — |
| `date` | Date | Yes | — | — | — |
| `description` | String | Yes | — | — | — |
| `durationMinutes` | Number | Yes | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `endTime` | Date | No | `null` | — | — |
| `isBillable` | Boolean | No | `true` | — | — |
| `isDeleted` | Boolean | No | `false` | — | — |
| `project` | ObjectId | No | `null` | ref: `Project` | — |
| `source` | String | No | `"manual"` | enum: manual, timer | — |
| `startTime` | Date | No | `null` | — | — |
| `status` | String | No | `"draft"` | enum: draft, submitted, approved, rejected | — |
| `task` | ObjectId | No | `null` | ref: `Task` | — |
| `timesheet` | ObjectId | No | `null` | ref: `Timesheet` | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (12)**:
- `{"employee":1}`
- `{"date":1}`
- `{"project":1}`
- `{"task":1}`
- `{"category":1}`
- `{"isBillable":1}`
- `{"timesheet":1}`
- `{"status":1}`
- `{"isDeleted":1}`
- `{"employee":1,"date":1}`
- `{"employee":1,"status":1}`
- `{"project":1,"date":1}`

## Timesheet (`timesheets`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `approvalRequest` | ObjectId | No | `null` | ref: `ApprovalRequest` | — |
| `billableMinutes` | Number | No | `0` | — | — |
| `createdAt` | Date | No | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `reviewComment` | String | No | `""` | — | — |
| `reviewedAt` | Date | No | `null` | — | — |
| `reviewedBy` | ObjectId | No | `null` | ref: `Employee` | — |
| `status` | String | No | `"draft"` | enum: draft, submitted, approved, rejected, reopened | — |
| `submittedAt` | Date | No | `null` | — | — |
| `totalMinutes` | Number | No | `0` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `weekEnd` | Date | Yes | — | — | — |
| `weekStart` | Date | Yes | — | — | — |

**Indexes (5)**:
- `{"employee":1}`
- `{"weekStart":1}`
- `{"status":1}`
- `{"employee":1,"weekStart":1}` (unique)
- `{"status":1,"weekStart":1}`

## User (`users`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `email` | String | Yes | — | — | — |
| `emailVerifiedAt` | Date | No | `null` | — | — |
| `employee` | ObjectId | No | `null` | ref: `Employee` | — |
| `failedLoginAttempts` | Number | No | `0` | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `isDemo` | Boolean | No | `false` | — | — |
| `isEmailVerified` | Boolean | No | `true` | — | — |
| `lastLoginAt` | Date | No | `null` | — | — |
| `lockUntil` | Date | No | `null` | — | — |
| `loginHistory` | Array | No | `fn()` | — | — |
| `mustChangePassword` | Boolean | No | `false` | — | sensitive |
| `passwordChangedAt` | Date | No | `null` | — | sensitive |
| `passwordHash` | String | Yes | — | — | sensitive |
| `passwordHistory` | Array | No | `fn()` | — | sensitive |
| `privacyNoticeAcceptedAt` | Date | No | `null` | — | — |
| `role` | ObjectId | Yes | — | ref: `Role` | — |
| `tempPasswordExpiresAt` | Date | No | `null` | — | sensitive |
| `updatedAt` | Date | No | — | — | — |

**Indexes (2)**:
- `{"email":1}` (unique)
- `{"isDemo":1}`

## UserPreference (`userpreferences`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `dashboards` | Mixed | No | `fn()` | — | ⚠ Mixed (unvalidated) |
| `hiddenWidgets` | Array | No | `fn()` | — | — |
| `homeLayout` | Array | No | `fn()` | — | — |
| `pinnedModules` | Array | No | `fn()` | — | — |
| `sidebarCollapsed` | Boolean | No | `false` | — | — |
| `theme` | String | No | `"light"` | enum: light, dark, system | — |
| `updatedAt` | Date | No | — | — | — |
| `user` | ObjectId | Yes | — | ref: `User` | — |

**Indexes (1)**:
- `{"user":1}` (unique)
- ⚠ **Unvalidated Mixed fields**: `dashboards`

## ViewAsSession (`viewassessions`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `adminUser` | ObjectId | Yes | — | ref: `User` | — |
| `createdAt` | Date | No | — | — | — |
| `endedAt` | Date | No | `null` | — | — |
| `expiresAt` | Date | Yes | — | — | — |
| `ip` | String | No | `""` | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `reason` | String | No | `""` | — | — |
| `startedAt` | Date | No | `fn()` | — | — |
| `targetEmployee` | ObjectId | No | `null` | ref: `Employee` | — |
| `targetUser` | ObjectId | Yes | — | ref: `User` | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (4)**:
- `{"adminUser":1}`
- `{"targetUser":1}`
- `{"isActive":1}`
- `{"expiresAt":1}`

## VisibilitySettings (`visibilitysettings`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `employeeNoticeText` | String | No | `"Your attendance, tasks and work activity are visible to your manager, HR and company administrators for work purposes."` | — | — |
| `key` | String | No | `"default"` | — | — |
| `legalNoticeText` | String | No | `"Employee monitoring and data access must follow company policy and applicable privacy law; confirm with a legal professional."` | — | — |
| `managerSeesIndirect` | Boolean | No | `true` | — | — |
| `minAggregateGroupSize` | Number | No | `3` | — | — |
| `publicCardFields.availabilityStatus` | Boolean | No | `true` | — | — |
| `publicCardFields.department` | Boolean | No | `true` | — | — |
| `publicCardFields.designation` | Boolean | No | `true` | — | — |
| `publicCardFields.name` | Boolean | No | `true` | — | — |
| `publicCardFields.officialEmail` | Boolean | No | `true` | — | — |
| `publicCardFields.phone` | Boolean | No | `true` | — | — |
| `publicCardFields.photo` | Boolean | No | `true` | — | — |
| `publicCardFields.reportingManager` | Boolean | No | `true` | — | — |
| `showAvailabilityStatus` | Boolean | No | `true` | — | — |
| `updatedAt` | Date | No | — | — | — |
| `updatedBy` | ObjectId | No | `null` | ref: `User` | — |

**Indexes (1)**:
- `{"key":1}` (unique)

## Warning (`warnings`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `employee` | ObjectId | Yes | — | ref: `Employee` | — |
| `endDate` | Date | No | `null` | — | — |
| `improvementPlan` | String | No | `""` | — | — |
| `issuedAt` | Date | No | `fn()` | — | — |
| `issuedBy` | ObjectId | Yes | — | ref: `User` | — |
| `reason` | String | Yes | — | — | — |
| `resolutionNote` | String | No | `""` | — | — |
| `status` | String | No | `"active"` | enum: draft, active, closed | — |
| `title` | String | Yes | `"Performance Notice"` | — | — |
| `type` | String | No | `"warning"` | enum: warning, pip | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (3)**:
- `{"employee":1}`
- `{"type":1}`
- `{"status":1}`

## WorkflowConfig (`workflowconfigs`)

| Field | Type | Required | Default | Enum / Ref | Flags |
|---|---|---|---|---|---|
| `_id` | ObjectId | No | `fn()` | — | — |
| `createdAt` | Date | No | — | — | — |
| `description` | String | No | `""` | — | — |
| `isActive` | Boolean | No | `true` | — | — |
| `name` | String | Yes | — | — | — |
| `steps` | Array | No | `fn()` | — | — |
| `type` | String | Yes | — | enum: leave, expense, travel, asset, regularization, other | — |
| `updatedAt` | Date | No | — | — | — |

**Indexes (1)**:
- `{"type":1}` (unique)
