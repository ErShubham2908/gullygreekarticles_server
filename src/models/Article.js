const mongoose = require('mongoose');

const articleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Article title is required'],
      trim: true,
      maxlength: 180,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    subtitle: {
      type: String,
      trim: true,
      maxlength: 320,
      default: '',
    },
    body: {
      type: String,
      required: [true, 'Article content is required'],
    },
    tags: [
      {
        type: String,
        trim: true,
        lowercase: true,
      },
    ],
    isPaid: {
      type: Boolean,
      default: false,
    },
    headerImage: {
      type: String,
      required: [true, 'Header image is compulsory'],
    },
    middleImage: {
      type: String,
      default: null,
    },
    conclusionImage: {
      type: String,
      default: null,
    },
    extraImages: [
      {
        type: String,
      },
    ],
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'published',
      index: true,
    },
    readTimeMinutes: {
      type: Number,
      default: 1,
      min: 1,
    },
    views: {
      type: Number,
      default: 0,
    },
    clapsCount: {
      type: Number,
      default: 0,
    },
    clappedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  { timestamps: true }
);

articleSchema.index({ title: 'text', subtitle: 'text', tags: 'text', body: 'text' });

module.exports = mongoose.model('Article', articleSchema);
