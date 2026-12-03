import mongoose from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

export async function listActivities() {
  return Activity.find().lean();
}

function activityInputError(message: string) {
  return Object.assign(new Error(message), { status: 400 });
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw activityInputError('Activity data is required');
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };

  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || typeof type !== 'string'
    || type.trim().length === 0
    || typeof minutes !== 'number'
    || !Number.isFinite(minutes)
    || minutes <= 0
  ) {
    throw activityInputError('Valid userId, teamId, type, and minutes are required');
  }

  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(teamId)) {
    throw activityInputError('Activity references must be valid IDs');
  }

  const [user, team] = await Promise.all([
    User.findById(userId).select('_id').lean(),
    Team.findById(teamId).select('_id').lean(),
  ]);
  if (!user || !team) {
    throw activityInputError('Activity references must identify existing users and teams');
  }

  return Activity.create({
    user: user._id,
    team: team._id,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('Team data is required'), { status: 400 });
  }

  const { name, mascot, members = [] } = input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };

  if (typeof name !== 'string' || name.trim().length === 0) {
    throw Object.assign(new Error('A team name is required'), { status: 400 });
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw Object.assign(new Error('A team mascot is required'), { status: 400 });
  }
  if (!Array.isArray(members)) {
    throw Object.assign(new Error('Team members must be an array'), { status: 400 });
  }

  const memberIds = members.map((member) => {
    if (typeof member !== 'string' || !mongoose.isValidObjectId(member)) {
      throw Object.assign(new Error('Team members must be valid IDs'), { status: 400 });
    }
    return member;
  });
  const existingMembers = await User.find({ _id: { $in: memberIds } }).select('_id').lean();
  if (existingMembers.length !== memberIds.length) {
    throw Object.assign(new Error('Team members must identify existing users'), { status: 400 });
  }

  const team = await Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members: memberIds,
  });
  if (memberIds.length > 0) {
    await User.updateMany(
      { _id: { $in: memberIds } },
      { $set: { team: team._id } },
    );
  }
  return team;
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate([
    {
      $group: {
        _id: '$team',
        totalPoints: { $sum: '$points' },
      },
    },
  ]);

  const teamIds = totals
    .map((entry) => entry._id)
    .filter((teamId): teamId is mongoose.Types.ObjectId => teamId != null);
  const teams = await Team.find({ _id: { $in: teamIds } })
    .select('_id name')
    .lean();
  const teamsById = new Map(
    teams.map((team) => [team._id.toString(), team.name]),
  );

  return totals
    .map((entry) => ({
      teamName: teamsById.get(entry._id?.toString()) ?? 'Unknown team',
      totalPoints: entry.totalPoints,
    }))
    .filter((entry) => entry.teamName !== 'Unknown team')
    .sort((a, b) => b.totalPoints - a.totalPoints)
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
    }));
}

export async function suggestWorkouts(_userEmail: string) {
  const userEmail = decodeURIComponent(_userEmail).trim().toLowerCase();
  if (!userEmail) {
    throw Object.assign(new Error('A user email is required'), { status: 400 });
  }

  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const recentActivities = await Activity.find({ user: user._id })
    .sort({ occurredAt: -1 })
    .limit(10)
    .lean();

  const activityCounts = new Map<string, number>();
  for (const activity of recentActivities) {
    activityCounts.set(activity.type, (activityCounts.get(activity.type) ?? 0) + 1);
  }

  let focus = user.fitnessGoal;
  if (activityCounts.size > 0) {
    const mostRecentType = recentActivities[0]?.type;
    if (mostRecentType === 'run' || mostRecentType === 'cycle' || mostRecentType === 'walk') {
      focus = 'endurance';
    } else if (mostRecentType === 'strength') {
      focus = 'strength';
    } else {
      focus = mostRecentType;
    }
  }

  const workouts = await Workout.find({ focus }).lean();
  if (workouts.length === 0) {
    const fallback = await Workout.find().lean();
    return fallback.slice(0, 1).map((workout) => ({
      ...workout,
      reason: `Matched to your ${focus} goal or recent activity.`,
    }));
  }

  return workouts.map((workout) => ({
    ...workout,
    reason: recentActivities[0]?.type
      ? `Recommended because your recent activity is ${recentActivities[0].type}.`
      : `Recommended for your ${focus} fitness goal.`,
  }));
}

export { User };
